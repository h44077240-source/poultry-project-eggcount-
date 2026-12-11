"""AI verification API endpoints."""
from datetime import datetime, timezone


def _to_utc_iso(dt: datetime) -> str:
    """Serialize datetimes as timezone-aware UTC ISO-8601 so clients format IST accurately."""
    if dt is None:
        return datetime.now(timezone.utc).isoformat()
    aware = dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)
    return aware.isoformat()
from typing import Optional
import os
# pyrefly: ignore [missing-import]
from fastapi import APIRouter, Depends, HTTPException, Request, UploadFile, File, Form
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.database.models import User, Evidence, AIVerification, AuditActionEnum, AIStatusEnum, EvidenceStatusEnum
from app.schemas.schemas import AIVerifyResult
from app.security.rbac import get_current_user, get_current_user_optional
from app.services.audit import log_action
from app.services.storage import storage

router = APIRouter(prefix="/api/ai", tags=["AI Verification"])

# In-memory store for background video processing jobs
VIDEO_JOBS: dict = {}


@router.post("/verify/{evidence_id}", response_model=AIVerifyResult)
async def verify_evidence(
    evidence_id: str,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Trigger AI verification on a specific evidence record."""
    ev = db.query(Evidence).filter(Evidence.id == evidence_id, Evidence.deleted_at == None).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Evidence not found")

    # Load image
    if ev.storage_url and isinstance(storage, __import__('app.services.storage', fromlist=['LocalStorageBackend']).LocalStorageBackend):
        img_path = storage.get_absolute_path(ev.storage_url)
        if img_path and img_path.exists():
            image_bytes = img_path.read_bytes()
        else:
            raise HTTPException(status_code=404, detail="Image file not found on storage")
    else:
        raise HTTPException(status_code=400, detail="Cannot access image for verification")

    from app.ai.verifier import verify_image_content
    result = verify_image_content(image_bytes)

    # Update AI record
    ai = db.query(AIVerification).filter(AIVerification.evidence_id == evidence_id).first()
    if not ai:
        ai = AIVerification(evidence_id=evidence_id)
        db.add(ai)

    ai.status = AIStatusEnum[result["status"]]
    ai.tamper_probability = result["tamper_probability"]
    ai.confidence_score = result["confidence"]
    ai.verification_message = result["message"]
    details = result.get("details", {})
    ai.ela_score = details.get("ela_score")
    ai.noise_score = details.get("noise_score")
    ai.metadata_consistent = details.get("metadata_consistent", True)
    ai.verified_at = datetime.utcnow()

    # Update evidence status
    status_map = {
        "VERIFIED": EvidenceStatusEnum.VERIFIED,
        "SUSPICIOUS": EvidenceStatusEnum.SUSPICIOUS,
        "REVIEW_REQUIRED": EvidenceStatusEnum.REVIEW_REQUIRED,
    }
    ev.status = status_map.get(result["status"], EvidenceStatusEnum.UPLOADED)

    log_action(
        db, AuditActionEnum.AI_VERIFIED,
        user_id=current_user.id, resource_type="evidence", resource_id=evidence_id,
        description=f"AI verification: {result['status']} (tamper_prob={result['tamper_probability']})",
        result="SUCCESS", request=request,
    )
    db.commit()

    return AIVerifyResult(**result)


@router.get("/result/{evidence_id}", response_model=AIVerifyResult)
async def get_ai_result(
    evidence_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return the cached AI verification result for an evidence record."""
    ai = db.query(AIVerification).filter(AIVerification.evidence_id == evidence_id).first()
    if not ai:
        raise HTTPException(status_code=404, detail="No AI verification result found")

    return AIVerifyResult(
        status=ai.status.value,
        tamper_probability=ai.tamper_probability or 0.0,
        confidence=ai.confidence_score or 0.0,
        message=ai.verification_message or "No message available",
        details={
            "ela_score": ai.ela_score,
            "noise_score": ai.noise_score,
            "metadata_consistent": ai.metadata_consistent,
            "model_version": ai.model_version,
        },
    )

# pyrefly: ignore [missing-import]
from fastapi import APIRouter, Depends, HTTPException, Request, UploadFile, File, Form, BackgroundTasks 
import time
import os
import subprocess

# ... existing code ...

def save_to_dataset_and_train(image_bytes: bytes, detections: list):
    try:
        import cv2
        import numpy as np
        
        nparr = np.frombuffer(image_bytes, np.uint8)
        img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        if img is None:
            return
            
        image_height, image_width = img.shape[:2]
        
        # Define paths
        base_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../../egg-detection-system"))
        dataset_dir = os.path.join(base_dir, "dataset")
        images_dir = os.path.join(dataset_dir, "images", "train")
        labels_dir = os.path.join(dataset_dir, "labels", "train")
        train_script = os.path.join(base_dir, "backend", "train.py")
        lock_file = os.path.join(base_dir, "backend", "training.lock")
        
        os.makedirs(images_dir, exist_ok=True)
        os.makedirs(labels_dir, exist_ok=True)
        
        # Save image and label
        timestamp = int(time.time())
        filename = f"upload_{timestamp}"
        
        image_path = os.path.join(images_dir, f"{filename}.jpg")
        label_path = os.path.join(labels_dir, f"{filename}.txt")
        
        with open(image_path, "wb") as f:
            f.write(image_bytes)
            
        # Convert bounding boxes to YOLO format (class x_center y_center width height normalized)
        with open(label_path, "w") as f:
            for det in detections:
                # YOLO service returns bbox as [x1, y1, x2, y2]
                box = det["bbox"]
                if isinstance(box, list) and len(box) == 4:
                    x1, y1, x2, y2 = box
                    box_width = x2 - x1
                    box_height = y2 - y1
                    x_center = (x1 + box_width / 2.0) / image_width
                    y_center = (y1 + box_height / 2.0) / image_height
                    norm_width = box_width / image_width
                    norm_height = box_height / image_height
                else:
                    # Fallback if somehow it's a dict
                    x_center = (box.get("x", 0) + box.get("width", 0) / 2.0) / image_width
                    y_center = (box.get("y", 0) + box.get("height", 0) / 2.0) / image_height
                    norm_width = box.get("width", 0) / image_width
                    norm_height = box.get("height", 0) / image_height
                
                # Class 0 for egg_tray, Class 1 for hen
                cls_id = 0 if det.get("class") == "egg_tray" else 1
                f.write(f"{cls_id} {x_center:.6f} {y_center:.6f} {norm_width:.6f} {norm_height:.6f}\n")
                
        # Trigger background training if not already running
        if not os.path.exists(lock_file):
            print("Background YOLO training disabled for performance reasons.")
            # subprocess.Popen(["python", train_script], cwd=os.path.join(base_dir, "backend"))
        else:
            print("Training is already running. New image saved for next batch.")
            
    except Exception as e:
        print(f"Failed to process active learning data: {e}")

@router.post("/count-trays")
async def count_trays(
    background_tasks: BackgroundTasks,
    image: UploadFile = File(None),
    file: UploadFile = File(None),
    confidence_threshold: float = Form(0.40),
    target: str = Form("trays"),
    location_name: Optional[str] = Form(None),
    latitude: Optional[float] = Form(None),
    longitude: Optional[float] = Form(None),
    current_user: Optional[User] = Depends(get_current_user_optional)
):
    """Detect and count only egg trays in an uploaded image and perform active learning."""
    actual_file = image if image else file
    if not actual_file:
        raise HTTPException(status_code=400, detail="No image file provided")
        
    image_bytes = await actual_file.read()
    if not image_bytes:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")

    try:
        from app.ai.yolo_service import detect_objects
        # Passing default iou_threshold=0.45 inside the service, or can be added if needed
        result = detect_objects(image_bytes, conf_threshold=confidence_threshold)
        
        # Trigger active learning if trays were found
        if result.get("tray_count", 0) > 0:
            background_tasks.add_task(
                save_to_dataset_and_train, 
                image_bytes, 
                result["detections"]
            )
            
        # Filter detections based on target
        filtered_detections = []
        for det in result.get("detections", []):
            label = det.get("class", "").lower()
            if target == "trays" and ("tray" in label or "egg" in label):
                filtered_detections.append(det)
            elif target == "hens" and "hen" in label:
                filtered_detections.append(det)
            elif target == "eggs" and "egg" in label and "tray" not in label:
                filtered_detections.append(det)
                
        # Calculate counts
        if target == "trays":
            result["tray_count"] = sum(1 for d in filtered_detections if "tray" in d.get("class", "").lower())
            
            # Count eggs actually detected by YOLO
            detected_eggs = sum(1 for d in filtered_detections if "egg" in d.get("class", "").lower() and "tray" not in d.get("class", "").lower())
            
            expected_eggs = result["tray_count"] * 30
            result["expected_egg_count"] = expected_eggs
            
            # If eggs are detected individually, use that (supports tray deduction of missing eggs).
            # Otherwise, fallback to full trays (30 eggs each).
            if detected_eggs > 0:
                result["egg_count"] = detected_eggs
                result["missing_egg_count"] = expected_eggs - detected_eggs if expected_eggs > detected_eggs else 0
            else:
                result["egg_count"] = expected_eggs
                result["missing_egg_count"] = 0
                
            result["hen_count"] = 0
        elif target == "hens":
            result["hen_count"] = len(filtered_detections)
            result["tray_count"] = 0
            result["egg_count"] = 0
        elif target == "eggs":
            result["egg_count"] = len(filtered_detections)
            result["tray_count"] = 0
            result["hen_count"] = 0
            
        result.pop("annotated_frame", None)

        # Auto-save session if trays or eggs were detected
        if result.get("tray_count", 0) > 0 or result.get("egg_count", 0) > 0 or target == "trays":
            sess = record_egg_count_session(
                tray_count=result.get("tray_count", 0),
                egg_count=result.get("egg_count", 0),
                expected_egg_count=result.get("expected_egg_count", 0),
                missing_egg_count=result.get("missing_egg_count", 0),
                source_type="YOLO_SCAN",
                image_filename=getattr(actual_file, "filename", "scan.jpg") or "scan.jpg",
                detection_mode="yolo",
                confidence=confidence_threshold,
                location_name=location_name,
                latitude=latitude,
                longitude=longitude,
            )
            if sess:
                result["session_id"] = sess.id
                result["created_at"] = _to_utc_iso(sess.created_at)

        return result
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Error processing image: {str(e)}")


@router.post("/live-egg-detect")
async def live_egg_detect(
    frame: UploadFile = File(None),
    file: UploadFile = File(None),
    image: UploadFile = File(None),
    confidence_threshold: float = Form(0.35),
    target: str = Form("trays"),
):
    """Ultra-fast live frame detection endpoint for real-time mobile camera scanner."""
    actual_file = frame or file or image
    if not actual_file:
        raise HTTPException(status_code=400, detail="No frame provided")

    raw = await actual_file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Empty frame")

    try:
        import numpy as np
        import cv2
        from app.ai.yolo_service import detect_objects_image

        nparr = np.frombuffer(raw, np.uint8)
        img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        if img is None:
            return {"success": False, "error": "Cannot decode frame"}

        h, w = img.shape[:2]
        result = detect_objects_image(img, conf_threshold=confidence_threshold)

        # Filter detections based on target
        filtered_detections = []
        for det in result.get("detections", []):
            label = det.get("class", "").lower()
            if target == "trays" and ("tray" in label or "egg" in label):
                filtered_detections.append(det)
            elif target == "hens" and "hen" in label:
                filtered_detections.append(det)
            elif target == "eggs" and "egg" in label and "tray" not in label:
                filtered_detections.append(det)

        # Calculate counts
        tray_count = sum(1 for d in filtered_detections if "tray" in d.get("class", "").lower())
        detected_eggs = sum(1 for d in filtered_detections if "egg" in d.get("class", "").lower() and "tray" not in d.get("class", "").lower())

        if target == "trays":
            expected_eggs = tray_count * 30
            egg_count = detected_eggs if detected_eggs > 0 else expected_eggs
            missing_eggs = max(0, expected_eggs - detected_eggs) if (detected_eggs > 0 and expected_eggs > detected_eggs) else 0
            hen_count = 0
        elif target == "hens":
            hen_count = len(filtered_detections)
            tray_count = 0
            egg_count = 0
            expected_eggs = 0
            missing_eggs = 0
        else:
            egg_count = len(filtered_detections)
            tray_count = 0
            hen_count = 0
            expected_eggs = 0
            missing_eggs = 0

        return {
            "success": True,
            "tray_count": tray_count,
            "egg_count": egg_count,
            "hen_count": hen_count,
            "expected_egg_count": expected_eggs,
            "missing_egg_count": missing_eggs,
            "confidence": result.get("confidence", 0.0),
            "detections": filtered_detections,
            "frame_width": w,
            "frame_height": h,
            "result_image": result.get("result_image", "")
        }
    except Exception as e:
        import traceback
        traceback.print_exc()
        return {"success": False, "error": str(e), "detections": []}


# ─── OpenAI Vision: Egg & Tray counting ──────────────────────────────────────

# Allowed MIME types for the vision endpoint
_ALLOWED_VISION_TYPES = {
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
}

_EXT_TO_MIME = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
}


def _resolve_content_type(upload: UploadFile) -> str:
    """Return a valid MIME type, falling back to sniffing from the filename extension."""
    from pathlib import Path as _Path
    ct = (upload.content_type or "").lower()
    # Normalise image/jpg -> image/jpeg
    if ct == "image/jpg":
        ct = "image/jpeg"
    if ct in _ALLOWED_VISION_TYPES:
        return ct
    # Fall back to extension-based inference
    suffix = _Path(upload.filename or "").suffix.lower()
    return _EXT_TO_MIME.get(suffix, ct)  # return original if still unknown


@router.post("/analyze-egg-image", tags=["Egg Counting"])
async def analyze_egg_image(
    image: UploadFile = File(..., description="Photo of eggs / egg trays (jpg, jpeg, png, webp)"),
    target: str = Form("trays"),
    location_name: Optional[str] = Form(None),
    latitude: Optional[float] = Form(None),
    longitude: Optional[float] = Form(None),
    current_user: Optional[User] = Depends(get_current_user_optional),
):
    """
    POST /api/analyze-egg-image

    Analyzes an uploaded photo using OpenAI GPT-4o Vision and returns a
    structured JSON count of eggs and egg trays — separately.

    Returns:
        {
            "success": true,
            "egg_count": 120,
            "tray_count": 10,
            "tray_types": { "green_plastic": 8, "paper_cardboard": 2, "other": 0, "unknown": 0 },
            "confidence": "medium",
            "image_quality": "good",
            "notes": "..."
        }
    """
    from app.config import settings
    from app.schemas.egg_analysis import EggAnalysisResponse

    # ── 1. Validate file presence ────────────────────────────────────────────
    if not image or not image.filename:
        raise HTTPException(status_code=400, detail="No image file provided.")

    # ── 2. Validate MIME type ────────────────────────────────────────────
    content_type = _resolve_content_type(image)
    if content_type not in _ALLOWED_VISION_TYPES:
        raise HTTPException(
            status_code=415,
            detail=(
                f"Unsupported image format: '{content_type}'. "
                "Please upload a JPG, JPEG, PNG, or WEBP image."
            ),
        )

    # ── 3. Read and validate file size ───────────────────────────────────────
    image_bytes = await image.read()
    if not image_bytes:
        raise HTTPException(status_code=400, detail="The uploaded file is empty.")

    max_bytes = settings.OPENAI_MAX_IMAGE_SIZE_MB * 1024 * 1024
    if len(image_bytes) > max_bytes:
        raise HTTPException(
            status_code=413,
            detail=(
                f"Image is too large ({len(image_bytes) // (1024*1024)} MB). "
                f"Maximum allowed size is {settings.OPENAI_MAX_IMAGE_SIZE_MB} MB."
            ),
        )

    # ── 5. Call the Vision detector ──────────────────────────────────
    try:
        from app.ai.detector_interface import get_detector
        detector = get_detector()
        analysis = detector.analyze(image_bytes, content_type, target)
        
        # Calculate expected and missing eggs for deduction logic if user selected trays
        if target == "trays" and analysis.get("success"):
            tray_count = analysis.get("tray_count", 0)
            expected_eggs = tray_count * 30
            analysis["expected_egg_count"] = expected_eggs
            
            # OpenAI natively returns BOTH egg_count and tray_count in the same response
            detected_eggs = analysis.get("egg_count", 0)
            
            # If the model explicitly counted individual eggs, calculate deduction
            if detected_eggs > 0:
                analysis["egg_count"] = detected_eggs
                analysis["missing_egg_count"] = expected_eggs - detected_eggs if expected_eggs > detected_eggs else 0
            else:
                analysis["egg_count"] = expected_eggs
                analysis["missing_egg_count"] = 0

        if analysis.get("tray_count", 0) > 0 or analysis.get("egg_count", 0) > 0 or target == "trays":
            sess = record_egg_count_session(
                tray_count=analysis.get("tray_count", 0),
                egg_count=analysis.get("egg_count", 0),
                expected_egg_count=analysis.get("expected_egg_count", 0),
                missing_egg_count=analysis.get("missing_egg_count", 0),
                source_type="IMAGE_UPLOAD",
                image_filename=getattr(image, "filename", "photo.jpg") or "photo.jpg",
                detection_mode="openai",
                confidence=1.0 if analysis.get("confidence") == "high" else 0.8,
                location_name=location_name,
                latitude=latitude,
                longitude=longitude,
            )
            if sess:
                analysis["session_id"] = sess.id
                analysis["created_at"] = _to_utc_iso(sess.created_at)

        return analysis
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(
            status_code=422,
            detail=f"Unable to process AI response: {exc}",
        )
    except Exception as exc:
        try:
            from app.ai.yolo_detector import CustomYOLODetector
            fallback_detector = CustomYOLODetector()
            analysis = fallback_detector.analyze(image_bytes, content_type, target)
            return EggAnalysisResponse(**analysis)
        except Exception:
            pass
        import traceback
        traceback.print_exc()
        err_msg = str(exc).lower()
        if "rate limit" in err_msg or "quota" in err_msg or "429" in err_msg:
            raise HTTPException(
                status_code=429,
                detail="OpenAI API rate limit reached. Please wait a moment and try again.",
            )
        if any(x in err_msg for x in ["invalid api key", "invalid_api_key", "incorrect api key", "authentication", "401"]):
            raise HTTPException(
                status_code=401,
                detail="Invalid OpenAI API key. Please check your OPENAI_API_KEY setting.",
            )
        raise HTTPException(
            status_code=502,
            detail="Unable to analyze this image. Please upload a clearer photo and try again.",
        )

    # ── 6. Auto-save session & return ────────────────────────────────────────
    if analysis.get("tray_count", 0) > 0 or analysis.get("egg_count", 0) > 0 or target == "trays":
        sess = record_egg_count_session(
            tray_count=analysis.get("tray_count", 0),
            egg_count=analysis.get("egg_count", 0),
            expected_egg_count=analysis.get("expected_egg_count", 0),
            missing_egg_count=analysis.get("missing_egg_count", 0),
            source_type="IMAGE_UPLOAD",
            image_filename=getattr(image, "filename", "photo.jpg") or "photo.jpg",
            detection_mode="openai",
            confidence=1.0 if analysis.get("confidence") == "high" else 0.8
        )
        if sess:
            analysis["session_id"] = sess.id
            analysis["created_at"] = _to_utc_iso(sess.created_at)

    return EggAnalysisResponse(**analysis)


@router.post("/analyze-dual-egg-images", tags=["Egg Counting"])
async def analyze_dual_egg_images(
    top_image: UploadFile = File(..., description="Top view photo of egg trays"),
    side_image: UploadFile = File(..., description="Side view photo of egg trays"),
    target: str = Form("trays"),
    location_name: Optional[str] = Form(None),
    latitude: Optional[float] = Form(None),
    longitude: Optional[float] = Form(None),
    current_user: Optional[User] = Depends(get_current_user_optional),
):
    """
    Analyzes two images (Top View and Side View) to calculate total trays.
    """
    from app.config import settings
    from app.schemas.egg_analysis import EggAnalysisResponse

    if not top_image or not top_image.filename or not side_image or not side_image.filename:
        raise HTTPException(status_code=400, detail="Both top and side image files are required.")

    top_content_type = _resolve_content_type(top_image)
    side_content_type = _resolve_content_type(side_image)

    if top_content_type not in _ALLOWED_VISION_TYPES or side_content_type not in _ALLOWED_VISION_TYPES:
        raise HTTPException(
            status_code=415,
            detail="Unsupported image format. Please upload JPG, PNG, or WEBP."
        )

    top_image_bytes = await top_image.read()
    side_image_bytes = await side_image.read()

    max_bytes = settings.OPENAI_MAX_IMAGE_SIZE_MB * 1024 * 1024
    if len(top_image_bytes) > max_bytes or len(side_image_bytes) > max_bytes:
        raise HTTPException(
            status_code=413,
            detail=f"One or both images are too large. Max allowed size is {settings.OPENAI_MAX_IMAGE_SIZE_MB} MB."
        )

    try:
        from app.ai.egg_tray_service import analyze_dual_egg_trays
        analysis = analyze_dual_egg_trays(top_image_bytes, side_image_bytes)
        sess = record_egg_count_session(
            tray_count=analysis.get("tray_count", 0),
            egg_count=analysis.get("egg_count", 0),
            expected_egg_count=analysis.get("expected_egg_count", 0),
            missing_egg_count=analysis.get("missing_egg_count", 0),
            source_type="DUAL_VIEW",
            image_filename=f"{getattr(top_image, 'filename', 'top.jpg')}+{getattr(side_image, 'filename', 'side.jpg')}",
            detection_mode="dual_ai",
            confidence=0.9,
            location_name=location_name,
            latitude=latitude,
            longitude=longitude,
        )
        if sess:
            analysis["session_id"] = sess.id
            analysis["created_at"] = _to_utc_iso(sess.created_at)
        return EggAnalysisResponse(**analysis)
    except Exception as exc:
        logger.warning("Dedicated egg tray YOLO dual analysis notice: %s. Trying detector fallback...", exc)
        try:
            from app.ai.detector_interface import get_detector
            detector = get_detector()
            analysis = detector.analyze_dual(top_image_bytes, side_image_bytes, top_content_type, side_content_type, target)
            if target == "trays" and analysis.get("success"):
                analysis["egg_count"] = analysis.get("tray_count", 0) * 30
            sess = record_egg_count_session(
                tray_count=analysis.get("tray_count", 0),
                egg_count=analysis.get("egg_count", 0),
                expected_egg_count=analysis.get("expected_egg_count", 0),
                missing_egg_count=analysis.get("missing_egg_count", 0),
                source_type="DUAL_VIEW",
                image_filename=f"{getattr(top_image, 'filename', 'top.jpg')}+{getattr(side_image, 'filename', 'side.jpg')}",
                detection_mode="dual_ai",
                confidence=0.9,
                location_name=location_name,
                latitude=latitude,
                longitude=longitude,
            )
            if sess:
                analysis["session_id"] = sess.id
                analysis["created_at"] = _to_utc_iso(sess.created_at)
            return EggAnalysisResponse(**analysis)

        except Exception as fallback_exc:
            logger.error("Dual egg analysis fallback failed: %s", fallback_exc, exc_info=True)
            raise HTTPException(status_code=502, detail=f"Unable to analyze dual images: {str(exc)}")


@router.post("/chat-analyze", tags=["Egg Counting"])
async def chat_analyze(
    message: str = Form(..., description="User's question or instruction"),
    image: UploadFile = File(None, description="Optional image attachment (jpg, jpeg, png, webp)"),
    language: str = Form("en", description="Response language: 'en' for English or 'tanglish' for Tanglish"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    POST /api/ai/chat-analyze

    Conversational AI assistant for KR Group Poultry. Answers user questions about
    farm reports, today's and date-wise egg & tray counts, hen tracking statistics,
    evidence verification status, and suspicious upload audits. Also accepts an optional
    image attachment to perform live visual analysis.
    """
    from app.config import settings
    from app.schemas.egg_analysis import ChatAnalyzeResponse

    # ── Read image if provided ───────────────────────────────────────────────
    image_bytes: Optional[bytes] = None
    mime_type = "image/jpeg"

    if image and image.filename:
        content_type = _resolve_content_type(image)
        if content_type not in _ALLOWED_VISION_TYPES:
            raise HTTPException(
                status_code=415,
                detail=(
                    f"Unsupported image format: '{content_type}'. "
                    "Please upload a JPG, JPEG, PNG, or WEBP image."
                ),
            )

        image_bytes = await image.read()
        if not image_bytes:
            raise HTTPException(status_code=400, detail="Attached image is empty.")

        max_bytes = settings.OPENAI_MAX_IMAGE_SIZE_MB * 1024 * 1024
        if len(image_bytes) > max_bytes:
            raise HTTPException(
                status_code=413,
                detail=(
                    f"Image is too large. Maximum allowed size is "
                    f"{settings.OPENAI_MAX_IMAGE_SIZE_MB} MB."
                ),
            )
        mime_type = content_type

    # ── Process chat query with live farm database context ─────────────────
    try:
        from app.ai.farm_chat_service import handle_farm_chat_query
        result = await handle_farm_chat_query(
            db=db,
            message=message,
            image_bytes=image_bytes,
            mime_type=mime_type,
            language=language
        )
    except Exception as exc:
        logger.error("Chat analyze error: %s", exc, exc_info=True)
        try:
            from app.ai.farm_chat_service import get_live_farm_data, rule_based_fallback_chat, build_chart_data_for_query
            farm_data = get_live_farm_data(db)
            fallback_reply = rule_based_fallback_chat(message, farm_data, language=language)
            fallback_chart = build_chart_data_for_query(message, farm_data)
            result = {"reply": fallback_reply, "analysis": None, "chart_data": fallback_chart}
        except Exception:
            try:
                from app.ai.farm_chat_service import detect_query_language
                is_tang = (language == "tanglish" or detect_query_language(message, explicit_language=language) == "tanglish")
            except Exception:
                is_tang = (language == "tanglish")
            result = {
                "reply": "Vanakkam! Pannai vivarangalai ippodhu pera mudiyavillai. Dhayavuseidhu siridhu neram kazhithu meendum muyarchikkavum." if is_tang else "Hello! Unable to load farm data at the moment, please try again shortly.",
                "analysis": None,
                "chart_data": None
            }

    # ── Automatically save conversation to AIChatHistory ───────────────────
    try:
        import json
        import uuid
        from app.database.models import AIChatHistory
        structured_json = None
        if result.get("analysis") or result.get("chart_data"):
            try:
                combined_meta = {
                    "analysis": result.get("analysis"),
                    "chart_data": result.get("chart_data")
                }
                structured_json = json.dumps(combined_meta)
            except Exception:
                pass
        
        chat_rec = AIChatHistory(
            id=str(uuid.uuid4()),
            created_at=datetime.utcnow(),
            user_id=current_user.id if current_user else None,
            user_name=current_user.full_name if current_user else "User",
            user_message=message,
            assistant_reply=result["reply"],
            has_image=bool(image_bytes),
            image_filename=image.filename if (image and image.filename) else None,
            structured_data=structured_json
        )
        db.add(chat_rec)
        db.commit()
    except Exception as chat_save_err:
        logger.warning("AIChatHistory save failed: %s", chat_save_err)

    return ChatAnalyzeResponse(
        reply=result["reply"],
        analysis=result.get("analysis"),
        chart_data=result.get("chart_data"),
    )

@router.post("/thermal-analyze", tags=["Thermal Analysis"])
async def thermal_analyze(
    image: UploadFile = File(..., description="Image or video frame for thermal analysis"),
    min_temp: float = Form(20.0),
    max_temp: float = Form(40.0),
    current_user: User = Depends(get_current_user),
):
    """
    POST /api/ai/thermal-analyze
    Simulates thermal camera detection for hens within a specific temperature range.
    """
    try:
        from fastapi.responses import FileResponse, JSONResponse
        import json
        
        image_bytes = await image.read()
        if not image_bytes:
            raise HTTPException(status_code=400, detail="Uploaded file is empty.")
            
        content_type = image.content_type or ""
        is_video = "video" in content_type or image.filename.endswith((".mp4", ".avi", ".mov", ".webm"))
            
        from app.ai.thermal_service import process_thermal_image, process_thermal_video
        
        from fastapi.concurrency import run_in_threadpool
        
        if is_video:
            import tempfile, os, threading, uuid
            from app.ai.thermal_service import process_video_job

            # Save uploaded bytes to temp file
            ext = os.path.splitext(image.filename)[1] if image.filename else ".mp4"
            if not ext:
                ext = ".mp4"
            tmp_in = tempfile.NamedTemporaryFile(delete=False, suffix=ext, prefix="upload_")
            tmp_in.write(image_bytes)
            tmp_in.flush()
            tmp_in.close()

            job_id = str(uuid.uuid4())
            VIDEO_JOBS[job_id] = {"status": "processing", "progress": 0, "video_path": None, "hen_count": 0, "error": None}

            def run_job():
                try:
                    result = process_video_job(tmp_in.name, job_id, VIDEO_JOBS, min_temp, max_temp)
                    VIDEO_JOBS[job_id]["status"]     = "done"
                    VIDEO_JOBS[job_id]["video_path"] = result["video_path"]
                    VIDEO_JOBS[job_id]["hen_count"]  = result["hen_count"]
                except Exception as e:
                    VIDEO_JOBS[job_id]["status"] = "error"
                    VIDEO_JOBS[job_id]["error"]  = str(e)

            threading.Thread(target=run_job, daemon=True).start()
            return {"success": True, "job_id": job_id, "is_video": True}
        else:
            result = await run_in_threadpool(process_thermal_image, image_bytes, min_temp, max_temp)
            result.pop("annotated_frame", None)
            return result
            
    except Exception as exc:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Error processing thermal media: {str(exc)}")

@router.get("/video-job-status/{job_id}")
async def video_job_status(job_id: str):
    """Poll for background video processing status."""
    job = VIDEO_JOBS.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    return job

@router.get("/serve-video/{job_id}")
async def serve_video(job_id: str):
    """Stream the fully-processed video file at normal speed."""
    from fastapi.responses import FileResponse
    job = VIDEO_JOBS.get(job_id)
    if not job or job["status"] != "done":
        raise HTTPException(status_code=404, detail="Video not ready")
    path = job["video_path"]
    if not path or not os.path.exists(path):
        raise HTTPException(status_code=404, detail="Video file missing")
    return FileResponse(path, media_type="video/mp4", filename="hen_count_result.mp4")


@router.get("/drone-stream")
async def drone_stream(ip: str):
    """Serve live MJPEG stream from drone IP using thermal analysis."""
    from fastapi.responses import StreamingResponse
    from app.ai.thermal_service import generate_thermal_stream
    
    # Optional: Basic validation of the IP or URL format
    if not ip.startswith("http") and not ip.startswith("rtsp") and not ip.startswith("rtmp") and not ip.startswith("udp"):
        # Assume it's a raw IP and format as an http stream if protocol is missing
        stream_url = f"http://{ip}:8080/video"
    else:
        stream_url = ip
        
    return StreamingResponse(
        generate_thermal_stream(stream_url),
        media_type="multipart/x-mixed-replace; boundary=frame"
    )

@router.get("/drone-stream/latest")
async def get_latest_drone_stream():
    """Get the final count and status of the latest drone stream session."""
    from app.ai.thermal_service import LATEST_STREAM_RECORD
    return LATEST_STREAM_RECORD

@router.get("/drone-stream/video")
async def get_latest_drone_video():
    """Serve the recorded mp4 file of the latest drone stream session."""
    from fastapi.responses import FileResponse
    from app.ai.thermal_service import LATEST_STREAM_RECORD
    import os
    
    video_path = LATEST_STREAM_RECORD.get("video_path")
    if not video_path or not os.path.exists(video_path):
        raise HTTPException(status_code=404, detail="No stream recording found.")
        
    return FileResponse(
        path=video_path,
        media_type="video/mp4",
        filename="drone_thermal_recording.mp4"
    )

@router.post("/upload-temp-video")
async def upload_temp_video(file: UploadFile = File(...)):
    """Saves uploaded video temporarily for immediate MJPEG streaming."""
    import tempfile
    
    image_bytes = await file.read()
    import os
    ext = os.path.splitext(file.filename)[1] if file.filename else ".mp4"
    if not ext:
        ext = ".mp4"
    tmp_in = tempfile.NamedTemporaryFile(delete=False, suffix=ext, prefix="stream_upload_")
    tmp_in.write(image_bytes)
    tmp_in.flush()
    tmp_in.close()
    
    return {"path": tmp_in.name}

@router.get("/stream-uploaded-video")
async def stream_uploaded_video(path: str):
    """Serve live MJPEG stream from an uploaded video file with perfectly smooth playback."""
    from fastapi.responses import StreamingResponse
    from app.ai.thermal_service import generate_uploaded_video_stream
    import os
    
    if not path or not os.path.exists(path):
        raise HTTPException(status_code=404, detail="File not found")
        
    return StreamingResponse(
        generate_uploaded_video_stream(path),
        media_type="multipart/x-mixed-replace; boundary=frame"
    )

@router.get("/stream-uploaded-count")
async def stream_uploaded_count(path: str):
    """Fetch the live count of hens from the currently playing uploaded MJPEG stream."""
    from app.ai.thermal_service import STREAM_COUNTS
    
    count = STREAM_COUNTS.get(path, 0)
    return {"count": count}


# ─── Egg Count Session Management Endpoints ──────────────────────────────────
import uuid
from app.database.models import EggCountSession
from app.schemas.schemas import EggCountSessionCreate, EggCountSessionResponse

def record_egg_count_session(
    tray_count: int,
    egg_count: int,
    expected_egg_count: int = 0,
    missing_egg_count: int = 0,
    source_type: str = "IMAGE_UPLOAD",
    image_filename: str = None,
    detection_mode: str = "yolo",
    confidence: float = 0.85,
    location_name: str = None,
    latitude: float = None,
    longitude: float = None,
    saved_image_url: str = None,
    notes: str = None
) -> Optional[EggCountSession]:
    """Helper to persist an egg detection session."""
    try:
        from app.database.session import SessionLocal
        db = SessionLocal()
        try:
            sess = EggCountSession(
                id=str(uuid.uuid4()),
                created_at=datetime.utcnow(),
                source_type=source_type,
                image_filename=image_filename or "scan.jpg",
                tray_count=max(0, tray_count or 0),
                egg_count=max(0, egg_count or 0),
                expected_egg_count=max(0, expected_egg_count or (tray_count * 30 if tray_count else 0)),
                missing_egg_count=max(0, missing_egg_count or 0),
                detection_mode=detection_mode,
                confidence=float(confidence or 0.85),
                location_name=location_name,
                latitude=latitude,
                longitude=longitude,
                saved_image_url=saved_image_url,
                notes=notes
            )
            db.add(sess)
            db.commit()
            db.refresh(sess)
            return sess
        finally:
            db.close()
    except Exception as e:
        print(f"[EggCountSession Record Error] {e}")
        return None


@router.post("/egg-sessions", response_model=EggCountSessionResponse)
def create_egg_count_session(payload: EggCountSessionCreate, db: Session = Depends(get_db)):
    """Save an egg detection session with date, timestamp, trays, eggs, and deductions."""
    sess = EggCountSession(
        id=str(uuid.uuid4()),
        created_at=datetime.utcnow(),
        source_type=payload.source_type,
        image_filename=payload.image_filename,
        tray_count=payload.tray_count,
        egg_count=payload.egg_count,
        expected_egg_count=payload.expected_egg_count or (payload.tray_count * 30),
        missing_egg_count=payload.missing_egg_count,
        detection_mode=payload.detection_mode,
        confidence=payload.confidence,
        location_name=payload.location_name,
        latitude=payload.latitude,
        longitude=payload.longitude,
        saved_image_url=payload.saved_image_url,
        notes=payload.notes
    )
    db.add(sess)
    db.commit()
    db.refresh(sess)
    return sess


@router.post("/egg-sessions/{session_id}/stamped-image")
async def upload_stamped_egg_session_image(
    session_id: str,
    file: UploadFile = File(...),
    location_name: Optional[str] = Form(None),
    latitude: Optional[float] = Form(None),
    longitude: Optional[float] = Form(None),
    db: Session = Depends(get_db),
):
    """Save the stamped Geo-Tagged Egg Count image (with white location/date/time footer) to storage and link to session."""
    from pathlib import Path
    from app.config import settings

    sess = db.query(EggCountSession).filter(EggCountSession.id == session_id).first()
    if not sess:
        raise HTTPException(status_code=404, detail="Session record not found")

    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Empty image file")

    save_dir = Path(settings.LOCAL_STORAGE_PATH) / "egg_counts"
    save_dir.mkdir(parents=True, exist_ok=True)
    safe_id = "".join(c for c in session_id if c.isalnum() or c in ("-", "_"))
    out_name = f"egg_{safe_id}.jpg"
    out_path = save_dir / out_name
    out_path.write_bytes(raw)

    sess.saved_image_url = f"/uploads/egg_counts/{out_name}"
    if location_name:
        sess.location_name = location_name[:500]
    if latitude is not None:
        sess.latitude = latitude
    if longitude is not None:
        sess.longitude = longitude
    db.commit()
    db.refresh(sess)

    return {
        "success": True,
        "session_id": sess.id,
        "saved_image_url": sess.saved_image_url,
        "location_name": sess.location_name,
        "latitude": sess.latitude,
        "longitude": sess.longitude,
    }


@router.get("/egg-sessions", response_model=list[EggCountSessionResponse])
def get_egg_count_sessions(limit: int = 50, db: Session = Depends(get_db)):
    """Retrieve recent egg count sessions, ordered newest first."""
    return db.query(EggCountSession).order_by(EggCountSession.created_at.desc()).limit(limit).all()


@router.delete("/egg-sessions/{session_id}")
def delete_egg_count_session(session_id: str, db: Session = Depends(get_db)):
    """Delete a specific egg count session by ID."""
    sess = db.query(EggCountSession).filter(EggCountSession.id == session_id).first()
    if not sess:
        raise HTTPException(status_code=404, detail="Session record not found")
    db.delete(sess)
    db.commit()
    return {"success": True, "message": "Egg count record deleted successfully"}


@router.delete("/egg-sessions")
def clear_all_egg_count_sessions(db: Session = Depends(get_db)):
    """Clear all historical egg count sessions."""
    db.query(EggCountSession).delete()
    db.commit()
    return {"success": True, "message": "All egg count records cleared"}


@router.get("/egg-sessions/daily-summary")
def get_egg_sessions_daily_summary(db: Session = Depends(get_db)):
    """Return daily total egg and tray counts grouped by date."""
    sessions = db.query(EggCountSession).order_by(EggCountSession.created_at.desc()).all()
    day_map = {}
    for s in sessions:
        date_str = s.created_at.strftime("%Y-%m-%d")
        formatted = s.created_at.strftime("%d %b %Y")
        if date_str not in day_map:
            day_map[date_str] = {
                "date": date_str,
                "formatted_date": formatted,
                "total_eggs": 0,
                "total_trays": 0,
                "expected_eggs": 0,
                "missing_eggs": 0,
                "sessions_count": 0,
                "sessions": []
            }
        day_map[date_str]["total_eggs"] += (s.egg_count or 0)
        day_map[date_str]["total_trays"] += (s.tray_count or 0)
        day_map[date_str]["expected_eggs"] += (s.expected_egg_count or 0)
        day_map[date_str]["missing_eggs"] += (s.missing_egg_count or 0)
        day_map[date_str]["sessions_count"] += 1
        day_map[date_str]["sessions"].append({
            "id": s.id,
            "time": s.created_at.strftime("%I:%M:%S %p"),
            "tray_count": s.tray_count,
            "egg_count": s.egg_count,
            "expected_egg_count": s.expected_egg_count,
            "missing_egg_count": s.missing_egg_count,
            "detection_mode": s.detection_mode,
            "source_type": s.source_type,
            "confidence": s.confidence,
            "notes": s.notes
        })
    return list(day_map.values())


# ─── AI Chat History Endpoints ───────────────────────────────────────────────
from app.database.models import AIChatHistory
from app.schemas.schemas import AIChatHistoryResponse

@router.get("/chat-history", response_model=list[AIChatHistoryResponse], tags=["Egg Counting"])
def get_ai_chat_history(limit: int = 100, db: Session = Depends(get_db)):
    """Retrieve chat history records, newest first."""
    return db.query(AIChatHistory).order_by(AIChatHistory.created_at.desc()).limit(limit).all()


@router.get("/chat-history/daily-summary", tags=["Egg Counting"])
def get_ai_chat_history_daily(db: Session = Depends(get_db)):
    """Retrieve chat history grouped day-by-day with dates and messages."""
    records = db.query(AIChatHistory).order_by(AIChatHistory.created_at.desc()).all()
    day_map = {}
    for r in records:
        date_str = r.created_at.strftime("%Y-%m-%d")
        formatted = r.created_at.strftime("%d %b %Y (%A)")
        if date_str not in day_map:
            day_map[date_str] = {
                "date": date_str,
                "formatted_date": formatted,
                "total_messages": 0,
                "conversations": []
            }
        day_map[date_str]["total_messages"] += 1
        day_map[date_str]["conversations"].append({
            "id": r.id,
            "created_at": r.created_at.isoformat(),
            "time": r.created_at.strftime("%I:%M %p"),
            "user_name": r.user_name or "User",
            "user_message": r.user_message,
            "assistant_reply": r.assistant_reply,
            "has_image": r.has_image,
            "image_filename": r.image_filename,
            "structured_data": r.structured_data
        })
    return list(day_map.values())


@router.delete("/chat-history/{record_id}", tags=["Egg Counting"])
def delete_ai_chat_record(record_id: str, db: Session = Depends(get_db)):
    """Delete a specific chat history record."""
    rec = db.query(AIChatHistory).filter(AIChatHistory.id == record_id).first()
    if not rec:
        raise HTTPException(status_code=404, detail="Chat record not found")
    db.delete(rec)
    db.commit()
    return {"success": True, "message": "Chat history record deleted"}


@router.delete("/chat-history", tags=["Egg Counting"])
def clear_all_ai_chat_history(db: Session = Depends(get_db)):
    """Clear all chat history."""
    db.query(AIChatHistory).delete()
    db.commit()
    return {"success": True, "message": "All chat history records cleared"}



