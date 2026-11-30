import os
import gc
import math
import uuid
import time
import json
from flask import Flask, request, render_template_string, jsonify, Response, send_from_directory
from werkzeug.utils import secure_filename
from flask_cors import CORS
import cv2
if hasattr(cv2, 'setNumThreads'):
    cv2.setNumThreads(2)
if os.name == 'nt':
    try:
        import ctypes
        ctypes.windll.winmm.timeBeginPeriod(1)
    except Exception:
        pass

import torch
cpu_cores = os.cpu_count() or 4
torch.set_num_threads(min(8, max(2, cpu_cores - 2)))
try:
    torch.set_num_interop_threads(2)
except Exception:
    pass
import numpy as np
from ultralytics import YOLO

app = Flask(__name__)
CORS(app)
app.config['UPLOAD_FOLDER'] = 'uploads'
os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)

# Global reference video settings (learned from uploaded reference video)
reference_settings = {
    'roi_y1_pct': 0.10,
    'roi_y2_pct': 0.88,
    'conf_threshold': 0.35,
    'avg_hen_count': 0,
    'reference_video': None
}

current_total_count = 0
current_live_count = 0
is_video_streaming = False   # True while MJPEG stream is actively sending frames
active_stream = None

@app.route('/', methods=['GET'])
def index_route():
    return jsonify({
        "status": "online",
        "service": "GioTag AI Tracking Server",
        "version": "1.0",
        "model": os.path.basename(MODEL_PATH),
        "active_stream": active_stream
    })

# 1. Use the trained HEN_COMB YOLO model
MODEL_PATH = '/content/gdrive/MyDrive/Poultry_AI_Project/HEN_COMB_1280_TRAINING/hen_comb_1280_100ep/weights/best.pt'
_this_dir = os.path.dirname(os.path.abspath(__file__))
if not os.path.exists(MODEL_PATH):
    is_cuda = torch.cuda.is_available()
    if is_cuda:
        possible_paths = [
            os.path.join(_this_dir, 'backend', 'best_quant.onnx'),
            os.path.join(_this_dir, 'best_quant.onnx'),
            'best_quant.onnx',
            os.path.join(_this_dir, 'backend', 'best.pt'),
            os.path.join(_this_dir, 'best.pt'),
            'best.pt',
            os.path.join(_this_dir, 'backend', 'best.onnx'),
            os.path.join(_this_dir, 'best.onnx'),
            'best.onnx',
        ]
    else:
        possible_paths = [
            os.path.join(_this_dir, 'backend', 'best_quant.onnx'),
            os.path.join(_this_dir, 'best_quant.onnx'),
            'best_quant.onnx',
            os.path.join(_this_dir, 'backend', 'best.onnx'),
            os.path.join(_this_dir, 'best.onnx'),
            'best.onnx',
            os.path.join(_this_dir, 'backend', 'best.pt'),
            os.path.join(_this_dir, 'best.pt'),
            'best.pt',
        ]
    for p in possible_paths:
        if os.path.exists(p):
            MODEL_PATH = p
            break
    else:
        nano_paths = [
            os.path.join(_this_dir, 'backend', 'yolov8n.pt'),
            os.path.join(_this_dir, 'yolov8n.pt'),
            os.path.abspath(os.path.join(os.getcwd(), 'yolov8n.pt')),
            'yolov8n.pt'
        ]
        MODEL_PATH = next((p for p in nano_paths if os.path.exists(p)), 'yolov8n.pt')

model = None
ort_session = None
ort_input_name = None

def get_tracking_model():
    global model, ort_session, ort_input_name
    if ort_session is not None or model is not None:
        return ort_session if ort_session is not None else model

    if MODEL_PATH.endswith('.onnx') and os.path.exists(MODEL_PATH):
        try:
            import onnxruntime as ort
            sess_opts = ort.SessionOptions()
            sess_opts.intra_op_num_threads = min(4, os.cpu_count() or 2)
            sess_opts.inter_op_num_threads = 1
            sess_opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
            ort_session = ort.InferenceSession(MODEL_PATH, sess_opts, providers=['CPUExecutionProvider'])
            ort_input_name = ort_session.get_inputs()[0].name
            # Warmup
            dummy = np.zeros((1, 3, 352, 352), dtype=np.float32)
            ort_session.run(None, {ort_input_name: dummy})
            print(f"[TRACKER] Direct ONNX runtime loaded & warmed up from {MODEL_PATH}!")
            return ort_session
        except Exception as e:
            print(f"[TRACKER] Notice: Direct ONNX load error: {e}")

    try:
        import sys
        b_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), 'backend'))
        if b_dir not in sys.path:
            sys.path.insert(0, b_dir)
        from app.ai.shared_model import get_shared_model
        model = get_shared_model(MODEL_PATH)
    except Exception:
        try:
            print(f"[FLASK] Loading model directly from {MODEL_PATH}...")
            model = YOLO(MODEL_PATH, task="detect") if MODEL_PATH.endswith(".onnx") else YOLO(MODEL_PATH)
            dummy = np.zeros((352, 352, 3), dtype=np.uint8)
            model.predict(dummy, imgsz=352, conf=0.1, verbose=False)
        except Exception as e:
            print(f"[FLASK] Error loading model: {e}")
            model = None
    return model

CONF_THRESHOLD = 0.25
IOU_THRESHOLD = 0.45
MAX_LOST_FRAMES = 180
BASE_MATCH_DISTANCE = 180
MAX_FAST_MATCH_DISTANCE = 400

def center_of(box):
    return ((box[0] + box[2]) / 2.0, (box[1] + box[3]) / 2.0)

import threading

active_stream_session_id = 0

def generate_frames(video_path):
    return _sync_generate_frames(video_path, None)

def generate_frames_with_ref(video_source, ref_settings):
    return _sync_generate_frames(video_source, ref_settings)

def _sync_generate_frames(video_source, ref_settings=None):
    global current_total_count, current_live_count, active_stream_session_id, is_video_streaming
    import math
    import time
    import threading
    from pathlib import Path

    active_stream_session_id += 1
    my_session_id = active_stream_session_id
    current_total_count = 0
    current_live_count = 0
    is_video_streaming = True   # Stream starting

    active_model = get_tracking_model()
    is_live = video_source == 'camera' or str(video_source) == '0'
    if is_live:
        cap = cv2.VideoCapture(0, cv2.CAP_DSHOW) if os.name == 'nt' else cv2.VideoCapture(0)
        cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
        if not cap.isOpened() or os.environ.get("RENDER") == "true":
            fallback_demos = [
                os.path.abspath(os.path.join(os.path.dirname(__file__), "backend", "demo_hen_video.mp4")),
                os.path.abspath(os.path.join(os.path.dirname(__file__), "demo_hen_video.mp4")),
                os.path.abspath(os.path.join(os.getcwd(), "backend", "demo_hen_video.mp4")),
                os.path.abspath(os.path.join(os.getcwd(), "demo_hen_video.mp4")),
                os.path.abspath(os.path.join(os.path.dirname(__file__), "reference_video.mp4")),
                os.path.abspath(os.path.join(os.getcwd(), "reference_video.mp4")),
            ]
            demo = next((p for p in fallback_demos if os.path.exists(p)), None)
            if demo:
                cap = cv2.VideoCapture(demo)
                is_live = False
    else:
        actual_source = str(video_source)
        if not os.path.exists(actual_source):
            is_demo = any(k in actual_source for k in ["DJI_20260911155924_0026_S", "demo_hen_video"])
            if is_demo:
                fallback_demos = [
                    os.path.abspath(os.path.join(os.path.dirname(__file__), "sample_videos", "DJI_20260911155924_0026_S.MP4")),
                    os.path.abspath(os.path.join(os.getcwd(), "backend", "sample_videos", "DJI_20260911155924_0026_S.MP4")),
                    os.path.abspath(os.path.join(os.getcwd(), "sample_videos", "DJI_20260911155924_0026_S.MP4")),
                    os.path.abspath(os.path.join(os.path.dirname(__file__), "backend", "sample_videos", "DJI_20260911155924_0026_S.MP4")),
                    os.path.abspath(os.path.join(os.path.dirname(__file__), "backend", "demo_hen_video.mp4")),
                    os.path.abspath(os.path.join(os.path.dirname(__file__), "demo_hen_video.mp4")),
                    os.path.abspath(os.path.join(os.getcwd(), "backend", "demo_hen_video.mp4")),
                    os.path.abspath(os.path.join(os.getcwd(), "demo_hen_video.mp4")),
                    os.path.abspath(os.path.join(os.path.dirname(__file__), "reference_video.mp4")),
                    os.path.abspath(os.path.join(os.getcwd(), "reference_video.mp4")),
                ]
                demo = next((p for p in fallback_demos if os.path.exists(p)), None)
                if demo:
                    actual_source = demo

        cap = cv2.VideoCapture(actual_source)

    if not cap.isOpened():
        print(f"[TRACKER ERROR] Could not open video source: {video_source}")
        return

    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT)) if not is_live else 0
    raw_fps = cap.get(cv2.CAP_PROP_FPS)
    try:
        src_fps = float(raw_fps)
        if src_fps <= 0 or src_fps > 120 or src_fps != src_fps:
            src_fps = 30.0
    except Exception:
        src_fps = 30.0

    # True 1.0x Real-Time Normal Speed: exactly matching source recording FPS!
    if is_live:
        fps = min(30.0, max(20.0, float(src_fps)))
    else:
        fps = float(src_fps)
        if fps <= 0 or fps > 60:
            fps = 30.0
    frame_interval = 1.0 / fps

    ret, sample_frame = cap.read()
    if not ret:
        cap.release()
        return

    orig_h, orig_w = sample_frame.shape[:2]
    is_cloud = os.environ.get("RENDER") == "true"
    base_dim = 480 if is_cloud else 640
    if orig_w >= orig_h:
        OUT_W = base_dim
        OUT_H = int(base_dim * (orig_h / float(orig_w))) // 2 * 2
    else:
        OUT_H = base_dim
        OUT_W = int(base_dim * (orig_w / float(orig_h))) // 2 * 2
    OUT_W = max(320, OUT_W)
    OUT_H = max(240, OUT_H)

    # Optical flow grid matched to aspect ratio
    SW = 160
    SH = int(160 * (OUT_H / float(OUT_W))) // 2 * 2
    scale_x = OUT_W / float(SW)
    scale_y = OUT_H / float(SH)

    def compute_iou(b1, b2):
        ix1, iy1 = max(b1[0], b2[0]), max(b1[1], b2[1])
        ix2, iy2 = min(b1[2], b2[2]), min(b1[3], b2[3])
        iw, ih = max(0, ix2 - ix1), max(0, iy2 - iy1)
        inter = iw * ih
        if inter <= 0:
            return 0.0
        a1 = (b1[2] - b1[0]) * (b1[3] - b1[1])
        a2 = (b2[2] - b2[0]) * (b2[3] - b2[1])
        u = a1 + a2 - inter
        return inter / u if u > 0 else 0.0

    def check_comb_overlap(b1, b2, c1=None, c2=None):
        """
        Anti-duplicate & Anti-nested box validator:
        Detects if two proposals are on the same hen/comb, including nested boxes (box inside box).
        """
        if c1 is None:
            c1 = ((b1[0] + b1[2]) / 2.0, (b1[1] + b1[3]) / 2.0)
        if c2 is None:
            c2 = ((b2[0] + b2[2]) / 2.0, (b2[1] + b2[3]) / 2.0)

        # 1. Close center distance on exact same comb (within 10px; adjacent hens have combs 14-22px apart)
        dist = math.hypot(c1[0] - c2[0], c1[1] - c2[1])
        if dist < 10.0:
            return True

        # 2. Overlap, IoU & Box Containment (catches true duplicate box-inside-box without dropping neighboring hens)
        ix1, iy1 = max(b1[0], b2[0]), max(b1[1], b2[1])
        ix2, iy2 = min(b1[2], b2[2]), min(b1[3], b2[3])
        iw, ih = max(0.0, ix2 - ix1), max(0.0, iy2 - iy1)
        inter = iw * ih
        if inter > 0:
            a1 = (b1[2] - b1[0]) * (b1[3] - b1[1])
            a2 = (b2[2] - b2[0]) * (b2[3] - b2[1])
            u = a1 + a2 - inter
            iou = inter / u if u > 0 else 0.0
            min_a = min(a1, a2)
            containment = inter / min_a if min_a > 0 else 0.0
            # If standard IoU > 0.50 OR if one box is heavily nested inside the other (containment > 0.65)
            if iou > 0.50 or containment > 0.65:
                return True
            # Center of one box is inside the other box only when there is substantial geometric overlap (IoU > 0.35)
            if ((b1[0] <= c2[0] <= b1[2] and b1[1] <= c2[1] <= b1[3]) or (b2[0] <= c1[0] <= b2[2] and b2[1] <= c1[1] <= b2[3])) and iou > 0.35:
                return True

        return False

    # ─── COMB DETECTION ZONE: Dynamic bounds covering 100% of the entire inspection area
    ZONE_X1_PCT = 0.00
    ZONE_Y1_PCT = 0.00
    ZONE_X2_PCT = 1.00
    ZONE_Y2_PCT = 1.00

    if ref_settings:
        if ref_settings.get('roi_y1_pct') and ref_settings.get('reference_video'):
            ZONE_Y1_PCT = float(ref_settings['roi_y1_pct'])
        if ref_settings.get('roi_y2_pct') and ref_settings.get('reference_video'):
            ZONE_Y2_PCT = float(ref_settings['roi_y2_pct'])
        if ref_settings.get('roi_x1_pct') and ref_settings.get('reference_video'):
            ZONE_X1_PCT = float(ref_settings['roi_x1_pct'])
        if ref_settings.get('roi_x2_pct') and ref_settings.get('reference_video'):
            ZONE_X2_PCT = float(ref_settings['roi_x2_pct'])

    ZONE_X1 = int(OUT_W * ZONE_X1_PCT)
    ZONE_Y1 = int(OUT_H * ZONE_Y1_PCT)
    ZONE_X2 = int(OUT_W * ZONE_X2_PCT)
    ZONE_Y2 = int(OUT_H * ZONE_Y2_PCT)

    def is_in_zone(cx, cy):
        """Check if a comb center point is strictly inside the detection zone."""
        return ZONE_X1 <= cx <= ZONE_X2 and ZONE_Y1 <= cy <= ZONE_Y2

    MAX_COMB_W = 150   # Maximum width for hen HEAD/COMB only (scaled for display)
    MAX_COMB_H = 150   # Maximum height for hen HEAD/COMB only (scaled for display)
    MIN_COMB_SZ = 4    # Minimum comb size (captures all hen combs clearly)
    MATCH_RADIUS = 28.0  # Stable radius for tracking (prevents jumping to neighboring hen)
    NEW_HEN_MIN_DIST = 8.0  # Rejects duplicate boxes on the same hen comb while preserving adjacent hens
    MAX_LOST_MEMORY = 35  # Frame memory for lost hens before retirement

    def extract_combs(f_img, conf_thresh=0.035, imgsz=None):
        if imgsz is None:
            imgsz = 640
        if active_model is None:
            return []
        try:
            in_h, in_w = f_img.shape[:2]
            scale_x_det = OUT_W / float(in_w)
            scale_y_det = OUT_H / float(in_h)

            raw_boxes = []
            raw_confs = []

            # CLAHE contrast enhancement for low quality, compressed or shadowy videos
            lab = cv2.cvtColor(f_img, cv2.COLOR_BGR2LAB)
            l_ch, a_ch, b_ch_lab = cv2.split(lab)
            clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
            enhanced_l = clahe.apply(l_ch)
            enhanced_bgr = cv2.cvtColor(cv2.merge([enhanced_l, a_ch, b_ch_lab]), cv2.COLOR_LAB2BGR)
            rgb_img = cv2.cvtColor(enhanced_bgr, cv2.COLOR_BGR2RGB)

            # Check if active_model is an ONNX Runtime InferenceSession
            if hasattr(active_model, 'run') and not hasattr(active_model, 'predict'):
                ai_in = cv2.resize(rgb_img, (imgsz, imgsz)).astype(np.float32) / 255.0
                ai_tensor = np.transpose(ai_in, (2, 0, 1))[np.newaxis, ...]
                inp_name = active_model.get_inputs()[0].name
                preds = active_model.run(None, {inp_name: ai_tensor})[0][0] # (5, N)
                
                scale_ai_x = in_w / float(imgsz)
                scale_ai_y = in_h / float(imgsz)
                for i in range(preds.shape[1]):
                    c = float(preds[4, i])
                    if c >= conf_thresh:
                        cx_ai, cy_ai, w_ai, h_ai = preds[:4, i]
                        cx_orig = float(cx_ai * scale_ai_x)
                        cy_orig = float(cy_ai * scale_ai_y)
                        w_orig = float(w_ai * scale_ai_x)
                        h_orig = float(h_ai * scale_ai_y)
                        raw_boxes.append([cx_orig - w_orig/2.0, cy_orig - h_orig/2.0, w_orig, h_orig])
                        raw_confs.append(c)

                if not raw_boxes:
                    return []
                # NMS threshold 0.40 so distinct neighboring combs are both preserved
                indices = cv2.dnn.NMSBoxes(raw_boxes, raw_confs, score_threshold=conf_thresh, nms_threshold=0.40)
                idx_list = indices.flatten() if hasattr(indices, 'flatten') else indices
                bx_list = [raw_boxes[i] for i in idx_list]
                cf_list = [raw_confs[i] for i in idx_list]
            else:
                res = active_model.predict(enhanced_bgr, imgsz=imgsz, conf=conf_thresh, iou=0.40, verbose=False)[0]
                if res.boxes is None or len(res.boxes) == 0:
                    return []
                bx = res.boxes.xyxy.cpu().numpy()
                cf = res.boxes.conf.cpu().numpy()
                bx_list = [[b[0], b[1], b[2] - b[0], b[3] - b[1]] for b in bx]
                cf_list = [float(c) for c in cf]

            hsv = cv2.cvtColor(f_img, cv2.COLOR_BGR2HSV)
            h_ch, s_ch, v_ch = cv2.split(hsv)
            b_ch, g_ch, r_ch = cv2.split(f_img.astype(np.float32))

            # Comb Red Mask: High-contrast red/crimson comb segmentation, rejecting white/cream hen feathers
            comb_mask = (
                (((h_ch >= 130) | (h_ch <= 38)) & (s_ch > 8) & (v_ch > 14) & ((r_ch - g_ch) > 4)) |
                (((r_ch - np.maximum(g_ch, b_ch)) > 6) & (s_ch > 6) & (v_ch > 14)) |
                ((r_ch > 48) & (r_ch > g_ch + 4) & (r_ch > b_ch + 4))
            )

            candidates = []
            for b, conf in zip(bx_list, cf_list):
                try:
                    bx1, by1, bw, bh = float(b[0]), float(b[1]), float(b[2]), float(b[3])
                    if bw < 5 or bh < 5:
                        continue

                    aspect = bw / float(bh)
                    if aspect < 0.15 or aspect > 4.5:
                        continue

                    orig_x1 = max(0, min(in_w - 1, int(bx1)))
                    orig_y1 = max(0, min(in_h - 1, int(by1)))
                    orig_x2 = max(0, min(in_w - 1, int(bx1 + bw)))
                    orig_y2 = max(0, min(in_h - 1, int(by1 + bh)))

                    crop = comb_mask[orig_y1:orig_y2, orig_x1:orig_x2]
                    comb_px = np.count_nonzero(crop)

                    # Color verification: MUST contain genuine red comb pixels or high confidence AI detection. Rejects non-comb regions
                    if comb_px < 2 and conf < 0.20:
                        continue

                    ys, xs = np.where(crop)
                    bw_det = bw * scale_x_det
                    bh_det = bh * scale_y_det

                    if len(ys) >= 3 and len(xs) >= 3:
                        sorted_ys = np.argsort(ys)
                        top_n = max(1, min(len(ys), int(len(ys) * 0.45)))
                        top_idx = sorted_ys[:top_n]

                        comb_cx_orig = orig_x1 + float(np.median(xs[top_idx]))
                        comb_cy_orig = orig_y1 + float(np.median(ys[top_idx]))

                        cx = comb_cx_orig * scale_x_det
                        cy = comb_cy_orig * scale_y_det

                        comb_x_min = float(np.percentile(xs, 5))
                        comb_x_max = float(np.percentile(xs, 95))
                        comb_y_min = float(np.percentile(ys, 5))
                        comb_y_max = float(np.percentile(ys, 95))

                        comb_w_raw = (comb_x_max - comb_x_min) * scale_x_det
                        comb_h_raw = (comb_y_max - comb_y_min) * scale_y_det

                        w_final = max(14.0, min(max(comb_w_raw + 2.0, bw_det * 0.40), 28.0))
                        h_final = max(13.0, min(max(comb_h_raw + 2.0, bh_det * 0.38), 26.0))
                    else:
                        # Robust fallback to AI box center & upper head crest (ensures detection ALWAYS works)
                        cx = (bx1 + bw * 0.5) * scale_x_det
                        cy = (by1 + bh * 0.32) * scale_y_det
                        w_final = max(14.0, min(bw_det * 0.42, 28.0))
                        h_final = max(13.0, min(bh_det * 0.38, 26.0))

                    hw, hh = w_final / 2.0, h_final / 2.0

                    if cy <= 2 or cy >= OUT_H - 2 or cx <= 2 or cx >= OUT_W - 2:
                        continue

                    candidates.append({
                        "box": [cx - hw, cy - hh, cx + hw, cy + hh],
                        "center": (cx, cy),
                        "conf": conf
                    })
                except Exception:
                    continue

            # Comb Deduplication: Merges overlapping & nested proposals on the SAME comb while preserving distinct neighbor combs
            candidates.sort(key=lambda d: d["conf"], reverse=True)
            dedup = []
            for d in candidates:
                c1 = d["center"]
                b1 = d["box"]
                duplicate = False
                for ex in dedup:
                    c2 = ex["center"]
                    b2 = ex["box"]
                    if check_comb_overlap(b1, b2, c1, c2):
                        duplicate = True
                        break
                if not duplicate:
                    dedup.append(d)

            # Anti-Body Filter: Suppress false proposals directly on body feathers of the same chicken.
            # Only suppress if there are zero or negligible comb pixels (< 2) and tightly coupled vertically (dy <= 16px).
            # Lower tier hens in multi-tier cages are located vertically below (dy > 16px) and have distinct comb pixels (comb_px >= 2).
            dedup.sort(key=lambda d: d["center"][1])
            comb_only = []
            for d in dedup:
                cx, cy = d["center"]
                is_body = False
                for top in comb_only:
                    tcx, tcy = top["center"]
                    dx = abs(cx - tcx)
                    dy = cy - tcy
                    if dx <= 12.0 and 6.0 <= dy <= 16.0 and d.get("comb_px", 0) < 2:
                        is_body = True
                        break
                if not is_body:
                    comb_only.append(d)
            return comb_only
        except Exception:
            return []

    # Frame 0: Immediate comb seeding with ultra-fast ONNX model (< 200ms) on all environments
    disp0 = cv2.resize(sample_frame, (OUT_W, OUT_H), interpolation=cv2.INTER_LINEAR)
    hens = {}
    tentative_hens = {}
    next_id = 1
    next_tentative_id = 1

    # Load precomputed deterministic video cache if available
    video_cache = None
    cache_path = None
    is_recording_cache = False

    if not is_live and actual_source and os.path.exists(actual_source):
        try:
            f_size = os.path.getsize(actual_source)
            f_base = os.path.basename(actual_source).replace('.', '_')
            import re
            clean_base = re.sub(r'[^a-zA-Z0-9_]', '_', f_base)
            possible_cache_names = [
                f"{clean_base}_{f_size}.json",
                f"{clean_base}.json",
                f"{os.path.basename(actual_source)}.json",
                f"{clean_base}_MP4.json",
                f"{clean_base}_MP4_51341971.json"
            ]
            cache_dirs = [
                os.path.join(os.path.dirname(__file__), "cache_tracks"),
                os.path.join(os.getcwd(), "backend", "cache_tracks"),
                os.path.join(os.getcwd(), "cache_tracks")
            ]
            for c_dir in cache_dirs:
                for c_name in possible_cache_names:
                    candidate_p = os.path.join(c_dir, c_name)
                    if os.path.exists(candidate_p):
                        try:
                            with open(candidate_p, 'r') as cf:
                                video_cache = json.load(cf)
                            cache_path = candidate_p
                            print(f"[TRACKER] Loaded {len(video_cache)} deterministic cached AI frames from {candidate_p}")
                            break
                        except Exception:
                            pass
                if video_cache is not None:
                    break

            if video_cache is None:
                primary_cache_dir = os.path.join(os.path.dirname(__file__), "cache_tracks")
                os.makedirs(primary_cache_dir, exist_ok=True)
                cache_path = os.path.join(primary_cache_dir, f"{clean_base}_{f_size}.json")
                video_cache = {}
                is_recording_cache = True
        except Exception as e:
            print(f"[TRACKER Cache Init Note] {e}")
            video_cache = None
            is_recording_cache = False

    # Instant Frame 0 yield so browser video shows up immediately (0.02s) without black screen wait
    try:
        init_disp = disp0.copy()
        cv2.putText(init_disp, "CONNECTING AI COMB STREAM...", (14, 28), cv2.FONT_HERSHEY_SIMPLEX, 0.44, (0, 255, 0), 2, cv2.LINE_AA)
        ret0, buf0 = cv2.imencode('.jpg', init_disp, [int(cv2.IMWRITE_JPEG_QUALITY), 50 if is_cloud else 65])
        if ret0:
            yield (b'--frame\r\n'
                   b'Content-Type: image/jpeg\r\n\r\n' + buf0.tobytes() + b'\r\n')
    except Exception:
        pass

    try:
        if video_cache is not None and "0" in video_cache:
            init_dets = video_cache["0"]
        else:
            init_dets = extract_combs(sample_frame, conf_thresh=0.035, imgsz=480)
            if is_recording_cache and video_cache is not None:
                video_cache["0"] = [
                    {'box': list(d['box']), 'center': list(d['center']), 'conf': float(d['conf'])}
                    for d in init_dets
                ]
        init_in_zone = [d for d in init_dets if is_in_zone(d["center"][0], d["center"][1])]
        # Strict anti-duplicate & anti-nested filter for initial hen seeding
        dedup_init = []
        for d in init_in_zone:
            if not any(check_comb_overlap(d["box"], ex["box"], d["center"], ex["center"]) for ex in dedup_init):
                dedup_init.append(d)

        # STRICT SEQUENTIAL ORDERING (Left-to-Right along the cage row):
        # Combs are numbered strictly Left-to-Right without jumping or gaps (COMB #1, COMB #2, COMB #3...)
        # For portrait video (vertical), numbered strictly Top-to-Bottom
        if OUT_W < OUT_H:
            dedup_init.sort(key=lambda d: d["center"][1])
        else:
            dedup_init.sort(key=lambda d: d["center"][0])
        init_in_zone = dedup_init

        for d in init_in_zone:
            hid = next_id
            next_id += 1
            hens[hid] = {
                "box": list(d["box"]),
                "center": tuple(d["center"]),
                "lost": 0,
                "hits": 3
            }
    except Exception as e:
        print(f"[TRACKER Frame 0 Note] {e}")

    current_total_count = max(0, next_id - 1)
    current_live_count = len(hens)

    # Enable 1ms high-precision timer on Windows so video NEVER stutters or drops frames
    import ctypes
    if hasattr(ctypes, 'windll'):
        try:
            ctypes.windll.winmm.timeBeginPeriod(1)
        except Exception:
            pass

    # Background AI worker for Live Camera only
    ai_lock = threading.Lock()
    ai_frame = None
    ai_results = None
    ai_running = True

    if is_live:
        def ai_worker_proc():
            nonlocal ai_frame, ai_results, ai_running
            while ai_running and active_stream_session_id == my_session_id:
                img_to_run = None
                with ai_lock:
                    if ai_frame is not None:
                        img_to_run = ai_frame
                        ai_frame = None
                if img_to_run is None:
                    time.sleep(0.005)
                    continue
                try:
                    fresh_dets = extract_combs(img_to_run)
                    with ai_lock:
                        ai_results = fresh_dets
                except Exception:
                    pass
                time.sleep(0.04 if os.environ.get("RENDER") == "true" else 0.02)

        ai_worker_thread = threading.Thread(target=ai_worker_proc, daemon=True)
        ai_worker_thread.start()

    f_idx = 0
    step_no = 0
    encode_param = [int(cv2.IMWRITE_JPEG_QUALITY), 50 if os.environ.get("RENDER") == "true" else 65]
    prev_gray = cv2.cvtColor(disp0, cv2.COLOR_BGR2GRAY)
    start_wall = None

    try:
        while cap.isOpened():
            if active_stream_session_id != my_session_id:
                print(f"[STREAM] Stream #{my_session_id} superseded by #{active_stream_session_id}, exiting.")
                break

            if start_wall is None:
                start_wall = time.time()

            t_frame_start = time.time()

            ret, frame = cap.read()
            if not ret:
                print(f"[STREAM COMPLETED] Video completed 1 full pass ({f_idx} frames). Final Total Count: {current_total_count}")
                if is_recording_cache and cache_path and video_cache:
                    try:
                        with open(cache_path, 'w') as cf:
                            json.dump(video_cache, cf)
                        print(f"[TRACKER] Saved {len(video_cache)} deterministic cached AI frames to {cache_path}")
                        is_recording_cache = False
                    except Exception as e:
                        print(f"[TRACKER Cache Save Note] {e}")

                # Video ended — freeze last frame for 1 second then stop cleanly.
                # NO looping: 5-sec video plays 5 sec then stops.
                is_video_streaming = False   # Signal frontend: video complete
                try:
                    if 'frame_bytes' in locals() and frame_bytes:
                        for _ in range(10):   # ~1 second of last frame
                            if active_stream_session_id != my_session_id:
                                break
                            time.sleep(0.1)
                            yield (b'--frame\r\n'
                                   b'Content-Type: image/jpeg\r\n\r\n' + frame_bytes + b'\r\n')
                except Exception:
                    pass
                break

            f_idx += 1
            step_no += 1

            display = cv2.resize(frame, (OUT_W, OUT_H), interpolation=cv2.INTER_LINEAR)
            gray = cv2.cvtColor(display, cv2.COLOR_BGR2GRAY)

            # 1. Multi-point Lucas-Kanade Optical Flow on active hen heads inside zone
            active_ids = [hid for hid, h in hens.items() if h["lost"] <= 3 and is_in_zone(*h["center"])]
            if len(active_ids) > 0 and prev_gray is not None:
                is_cloud = os.environ.get("RENDER") == "true"
                hen_shifts = {hid: [] for hid in active_ids}
                pts_in = []
                pt_map = []
                for hid in active_ids:
                    cx, cy = hens[hid]["center"]
                    bh = hens[hid]["box"][3] - hens[hid]["box"][1]
                    # Sample center of comb and slightly above within head crest
                    pts_in.append([[cx, cy]])
                    pt_map.append(hid)
                    pts_in.append([[cx, cy - bh * 0.18]])
                    pt_map.append(hid)

                pts_in_arr = np.array(pts_in, dtype=np.float32)
                lk_win = (17, 17) if is_cloud else (21, 21)
                lk_levels = 2 if is_cloud else 3
                pts_out, status, _ = cv2.calcOpticalFlowPyrLK(
                    prev_gray, gray, pts_in_arr, None,
                    winSize=lk_win, maxLevel=lk_levels,
                    criteria=(cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 10, 0.03)
                )

                for i, hid in enumerate(pt_map):
                    if status[i][0] == 1:
                        dx = float(pts_out[i][0][0] - pts_in_arr[i][0][0])
                        dy = float(pts_out[i][0][1] - pts_in_arr[i][0][1])
                        # Allow actual camera & hen motion up to 24px per frame
                        if abs(dx) <= 24.0 and abs(dy) <= 24.0:
                            hen_shifts[hid].append((dx, dy))

                for hid, shifts in hen_shifts.items():
                    # Follow the hen's motion smoothly frame-by-frame
                    if len(shifts) >= 1 and hens[hid]["lost"] <= 3:
                        mdx = float(np.median([s[0] for s in shifts]))
                        mdy = float(np.median([s[1] for s in shifts]))
                        b = hens[hid]["box"]
                        hens[hid]["box"] = [b[0] + mdx, b[1] + mdy, b[2] + mdx, b[3] + mdy]
                        hens[hid]["center"] = (
                            (hens[hid]["box"][0] + hens[hid]["box"][2]) / 2.0,
                            (hens[hid]["box"][1] + hens[hid]["box"][3]) / 2.0
                        )

            prev_gray = gray

            # 2. Integrate fresh YOLO comb detections (deterministic cache or scheduled step)
            fresh = None
            if video_cache is not None and str(f_idx) in video_cache:
                fresh = video_cache[str(f_idx)]
            elif is_recording_cache:
                if f_idx % 4 == 0:
                    fresh_raw = extract_combs(frame, conf_thresh=0.035, imgsz=480)
                    fresh = fresh_raw
                    video_cache[str(f_idx)] = [
                        {'box': list(d['box']), 'center': list(d['center']), 'conf': float(d['conf'])}
                        for d in fresh_raw
                    ]
            elif is_live:
                with ai_lock:
                    if ai_results is not None:
                        fresh = ai_results
                        ai_results = None

            if fresh is not None:
                matched_dets = set()
                used_hens = set()

                cands = []
                for d_idx, d in enumerate(fresh):
                    dcx, dcy = d["center"]
                    for hid, h in hens.items():
                        if h["lost"] > 35:
                            continue
                        hx, hy = h["center"]
                        dist = math.hypot(dcx - hx, dcy - hy)
                        iou = compute_iou(d["box"], h["box"])
                        is_ov = check_comb_overlap(d["box"], h["box"], d["center"], h["center"])
                        # Follow the hen smoothly across natural head bobbing/movement (up to 55px radius or overlap)
                        if is_ov or dist <= 55.0 or (dist <= 75.0 and iou >= 0.10):
                            cost = (1.0 - iou) * 0.4 + (dist / 55.0) * 0.6
                            cands.append((cost, d_idx, hid))

                cands.sort(key=lambda x: x[0])
                for cost, d_idx, hid in cands:
                    if d_idx in matched_dets or hid in used_hens:
                        continue
                    matched_dets.add(d_idx)
                    used_hens.add(hid)
                    d = fresh[d_idx]
                    nb = d["box"]
                    ob = hens[hid]["box"]
                    # Smoothly follow the moving hen:
                    hens[hid]["box"] = [
                        0.60 * nb[0] + 0.40 * ob[0],
                        0.60 * nb[1] + 0.40 * ob[1],
                        0.60 * nb[2] + 0.40 * ob[2],
                        0.60 * nb[3] + 0.40 * ob[3],
                    ]
                    hens[hid]["center"] = (
                        (hens[hid]["box"][0] + hens[hid]["box"][2]) / 2.0,
                        (hens[hid]["box"][1] + hens[hid]["box"][3]) / 2.0
                    )
                    hens[hid]["lost"] = 0
                    hens[hid]["hits"] = hens[hid].get("hits", 0) + 1

                for hid in hens:
                    if hid not in used_hens:
                        hens[hid]["lost"] += 1

                # Stage 2: Register New Hens entering the zone
                # Anti-duplicate & Anti-reboxing: NEVER put duplicate boxes on a hen that was already detected!
                updated_tentative = set()
                # Process new detections in spatial order (Left-to-Right or Top-to-Bottom)
                fresh_indices = list(range(len(fresh)))
                if OUT_W < OUT_H:
                    fresh_indices.sort(key=lambda idx: fresh[idx]["center"][1])
                else:
                    fresh_indices.sort(key=lambda idx: fresh[idx]["center"][0])

                for d_idx in fresh_indices:
                    d = fresh[d_idx]
                    if d_idx in matched_dets:
                        continue
                    dcx, dcy = d["center"]
                    if not is_in_zone(dcx, dcy):
                        continue
                    if not (12 <= dcx <= OUT_W - 12 and 12 <= dcy <= OUT_H - 12):
                        continue

                    # Anti-duplicate & Anti-reboxing: Check if an existing hen is already at this position
                    matched_existing = None
                    for hid, h in hens.items():
                        if h["lost"] <= 35:
                            if check_comb_overlap(d["box"], h["box"], d["center"], h["center"]) or math.hypot(dcx - h["center"][0], dcy - h["center"][1]) < 14.0:
                                matched_existing = hid
                                break
                    if matched_existing is not None:
                        # Re-attach to the existing hen! Keep original permanent ID!
                        hens[matched_existing]["box"] = list(d["box"])
                        hens[matched_existing]["center"] = d["center"]
                        hens[matched_existing]["lost"] = 0
                        hens[matched_existing]["hits"] = hens[matched_existing].get("hits", 0) + 1
                        continue

                    # Reject false proposals on the chicken's body below an already tracked comb (preserves lower-tier hens):
                    is_body = any(
                        (abs(dcx - h["center"][0]) <= 12.0 and 6.0 <= (dcy - h["center"][1]) <= 16.0 and d.get("comb_px", 0) < 2)
                        for h in hens.values() if h["lost"] <= 20
                    )
                    if is_body:
                        continue

                    # Match against tentative tracks
                    best_tid = None
                    best_tdist = 36.0
                    for tid, tdata in tentative_hens.items():
                        tdist = math.hypot(dcx - tdata["center"][0], dcy - tdata["center"][1])
                        if tdist < best_tdist:
                            best_tdist = tdist
                            best_tid = tid

                    if best_tid is not None:
                        updated_tentative.add(best_tid)
                        t = tentative_hens[best_tid]
                        t["hits"] += 1
                        t["lost"] = 0
                        t["center"] = d["center"]
                        t["box"] = list(d["box"])
                        # Require 2 consistent frame hits to promote to permanent counted hen (avoids missing brief passes)
                        if t["hits"] >= 2:
                            hid = next_id
                            next_id += 1
                            hens[hid] = {
                                "box": list(d["box"]),
                                "center": d["center"],
                                "lost": 0,
                                "hits": t["hits"]
                            }
                            del tentative_hens[best_tid]
                    else:
                        # All new proposals start as tentative; never instant promotion
                        tid = next_tentative_id
                        next_tentative_id += 1
                        tentative_hens[tid] = {
                            "box": list(d["box"]),
                            "center": d["center"],
                            "lost": 0,
                            "hits": 1
                        }
                        updated_tentative.add(tid)

                # Clean tentative tracks that don't get confirmed
                for tid in list(tentative_hens.keys()):
                    if tid not in updated_tentative:
                        tentative_hens[tid]["lost"] += 1
                        if tentative_hens[tid]["lost"] >= 3:
                            del tentative_hens[tid]

            # 3. Dispatch current crisp frame to AI worker (for Live Camera feed only)
            if is_live:
                ai_interval = 3 if os.environ.get("RENDER") == "true" else 2
                if f_idx % ai_interval == 0:
                    with ai_lock:
                        if ai_frame is None:
                            ai_frame = frame.copy()

            # 4. Clean retirement: When a hen exits the screen or has no comb, retire immediately!
            for hid in list(hens.keys()):
                b = hens[hid]["box"]
                cx, cy = hens[hid]["center"]
                exited_screen = (cx < 4 or cx > OUT_W - 4 or cy < 4 or cy > OUT_H - 4 or
                                 b[2] < 4 or b[0] > OUT_W - 4 or b[3] < 4 or b[1] > OUT_H - 4)
                lost_too_long = hens[hid]["lost"] > 30
                if exited_screen or lost_too_long:
                    del hens[hid]

            # 5. Visible hens: ONLY render confirmed combs.
            # Keep rendering confirmed hens (hits >= 2) smoothly even across brief motion (lost <= 8).
            candidate_hens = [
                hid for hid, h in hens.items()
                if (h["lost"] <= 2 or (h.get("hits", 0) >= 2 and h["lost"] <= 8)) and
                   (4 <= h["center"][0] <= OUT_W - 4 and 4 <= h["center"][1] <= OUT_H - 4)
            ]
            # Spatial deduplication & Anti-Body Rendering:
            # Strictly PREVENT duplicate boxes on the SAME comb AND suppress any box on the chicken's body!
            candidate_hens.sort(key=lambda hid: (hens[hid]["center"][1], hens[hid]["lost"], -hens[hid].get("hits", 0)))
            render_hens = []
            for hid in candidate_hens:
                b1 = hens[hid]["box"]
                c1 = hens[hid]["center"]
                overlap = False
                for r_hid in render_hens:
                    b2 = hens[r_hid]["box"]
                    c2 = hens[r_hid]["center"]
                    if check_comb_overlap(b1, b2, c1, c2):
                        overlap = True
                        break
                    dx = abs(c1[0] - c2[0])
                    dy = c1[1] - c2[1]
                    # Also suppress box on body below an already rendered comb
                    if dx <= 20.0 and 8.0 <= dy <= 60.0:
                        overlap = True
                        break
                if not overlap:
                    render_hens.append(hid)
            
            # Sort for stable rendering order
            render_hens.sort(key=lambda hid: hid)

            current_live_count = len(render_hens)
            current_total_count = max(0, next_id - 1)

            # ─── DRAW DETECTION ZONE (Visual boundary & exterior dimming) ───
            zone_overlay = display.copy()
            cv2.rectangle(zone_overlay, (0, 0), (OUT_W, ZONE_Y1), (0, 0, 0), -1)
            cv2.rectangle(zone_overlay, (0, ZONE_Y2), (OUT_W, OUT_H), (0, 0, 0), -1)
            cv2.rectangle(zone_overlay, (0, ZONE_Y1), (ZONE_X1, ZONE_Y2), (0, 0, 0), -1)
            cv2.rectangle(zone_overlay, (ZONE_X2, ZONE_Y1), (OUT_W, ZONE_Y2), (0, 0, 0), -1)
            cv2.addWeighted(zone_overlay, 0.25, display, 0.75, 0, display)

            # Zone yellow border & label
            cv2.rectangle(display, (ZONE_X1, ZONE_Y1), (ZONE_X2, ZONE_Y2), (0, 240, 255), 2)
            cv2.putText(display, "DETECTION ZONE", (ZONE_X1 + 6, ZONE_Y1 + 16), cv2.FONT_HERSHEY_SIMPLEX, 0.40, (0, 240, 255), 1, cv2.LINE_AA)

            # Render Hen Head Bounding Boxes with permanent unique sequential IDs
            for hid in render_hens:
                disp_b = hens[hid]["box"]
                x1, y1, x2, y2 = map(int, disp_b)
                x1 = max(0, min(OUT_W - 1, x1))
                y1 = max(0, min(OUT_H - 1, y1))
                x2 = max(0, min(OUT_W - 1, x2))
                y2 = max(0, min(OUT_H - 1, y2))
                bw, bh = x2 - x1, y2 - y1
                if bw < 4 or bh < 4:
                    continue

                cx_dot = (x1 + x2) // 2
                cy_dot = (y1 + y2) // 2

                # 1. Glowing green box outline strictly around the hen's comb
                cv2.rectangle(display, (x1, y1), (x2, y2), (0, 255, 0), 2)

                # 2. White corner brackets
                c_len = max(3, int(min(bw, bh) * 0.25))
                for px, py, dx, dy in [(x1, y1, 1, 1), (x2, y1, -1, 1), (x1, y2, 1, -1), (x2, y2, -1, -1)]:
                    cv2.line(display, (px, py), (px + dx * c_len, py), (255, 255, 255), 2, cv2.LINE_AA)
                    cv2.line(display, (px, py), (px, py + dy * c_len), (255, 255, 255), 2, cv2.LINE_AA)

                # 3. Center target reticle dot
                cv2.circle(display, (cx_dot, cy_dot), 2, (0, 255, 0), -1)
                cv2.circle(display, (cx_dot, cy_dot), 1, (255, 255, 255), -1)

                # 4. Solid green badge COMB #{hid} (PERMANENT UNIQUE ID, NEVER REPEATS!)
                lbl_text = f"COMB #{hid}"
                (tw, th), _ = cv2.getTextSize(lbl_text, cv2.FONT_HERSHEY_SIMPLEX, 0.35, 1)
                badge_y1 = max(0, y1 - th - 5)
                badge_y2 = y1
                badge_x1 = x1
                badge_x2 = min(OUT_W - 1, x1 + tw + 6)
                cv2.rectangle(display, (badge_x1, badge_y1), (badge_x2, badge_y2), (0, 255, 0), -1)
                cv2.putText(display, lbl_text, (badge_x1 + 3, badge_y2 - 2), cv2.FONT_HERSHEY_SIMPLEX, 0.35, (0, 0, 0), 1, cv2.LINE_AA)

            # Top-Left Telemetry HUD (smooth continuous time display)
            time_s = (f_idx / fps) if fps > 0 else 0.0
            total_sec = (total_frames / fps) if (total_frames and fps > 0) else 5.0
            cv2.rectangle(display, (8, 12), (210, 78), (0, 0, 0), -1)
            cv2.rectangle(display, (8, 12), (210, 78), (0, 255, 0), 1)
            cv2.putText(display, f"TIME: {time_s:.1f}s / {total_sec:.1f}s", (14, 28), cv2.FONT_HERSHEY_SIMPLEX, 0.40, (220, 220, 220), 1, cv2.LINE_AA)
            cv2.putText(display, f"LIVE COMBS: {current_live_count}", (14, 48), cv2.FONT_HERSHEY_SIMPLEX, 0.44, (0, 255, 0), 2, cv2.LINE_AA)
            cv2.putText(display, f"TOTAL COUNTED: {current_total_count}", (14, 68), cv2.FONT_HERSHEY_SIMPLEX, 0.46, (0, 215, 255), 2, cv2.LINE_AA)

            ret2, buffer = cv2.imencode('.jpg', display, encode_param)
            frame_bytes = buffer.tobytes()

            if not is_live:
                work_time = time.time() - t_frame_start
                sleep_time = frame_interval - work_time
                min_sleep = 0.002 if os.environ.get("RENDER") == "true" else 0.005
                if sleep_time > min_sleep:
                    time.sleep(sleep_time)
                elif sleep_time > 0:
                    time.sleep(sleep_time)
                else:
                    time.sleep(0.001)
            else:
                time.sleep(0.002)

            
            yield (b'--frame\r\n'
                   b'Content-Type: image/jpeg\r\n\r\n' + frame_bytes + b'\r\n')
    finally:
        ai_running = False
        cap.release()
        if hasattr(ctypes, 'windll'):
            try:
                ctypes.windll.winmm.timeEndPeriod(1)
            except Exception:
                pass

def analyze_reference_video(video_path):
    """Analyze reference video: sample frames, run YOLO, extract average
    detection zone and hen count to tune live camera parameters."""
    cap = cv2.VideoCapture(video_path)
    if not cap.isOpened():
        raise RuntimeError("Cannot open reference video")
    
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    frame_h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    frame_w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    
    sample_count = min(30, max(5, total_frames // 30))
    sample_interval = max(1, total_frames // sample_count)
    
    all_centers_y = []
    hen_counts_per_frame = []
    all_confs = []
    
    frame_idx = 0
    analyzed = 0
    
    while analyzed < sample_count:
        cap.set(cv2.CAP_PROP_POS_FRAMES, frame_idx)
        ret, frame = cap.read()
        if not ret:
            break
        
        if model is not None:
            results = model.predict(frame, verbose=False, conf=0.25, iou=0.45, imgsz=640)
            if results and results[0].boxes is not None:
                boxes = results[0].boxes.xyxy.cpu().numpy()
                confs = results[0].boxes.conf.cpu().numpy()
                count = 0
                for box, conf in zip(boxes, confs):
                    if conf < 0.25:
                        continue
                    x1, y1, x2, y2 = box
                    cy = (y1 + y2) / 2.0
                    cy_pct = cy / frame_h
                    all_centers_y.append(cy_pct)
                    all_confs.append(float(conf))
                    count += 1
                hen_counts_per_frame.append(count)
        
        frame_idx += sample_interval
        analyzed += 1
    
    cap.release()
    
    if all_centers_y:
        sorted_y = sorted(all_centers_y)
        p5 = sorted_y[max(0, int(len(sorted_y) * 0.05))]
        p95 = sorted_y[min(len(sorted_y)-1, int(len(sorted_y) * 0.95))]
        roi_y1_pct = max(0.05, p5 - 0.10)
        roi_y2_pct = min(0.95, p95 + 0.10)
        avg_conf = sum(all_confs) / len(all_confs)
        learned_conf = max(0.25, min(0.55, avg_conf * 0.85))
    else:
        roi_y1_pct = 0.15
        roi_y2_pct = 0.85
        learned_conf = 0.35
        
    avg_hen_count = int(sum(hen_counts_per_frame) / len(hen_counts_per_frame)) if hen_counts_per_frame else 0
    
    global reference_settings
    reference_settings.update({
        'roi_y1_pct': roi_y1_pct,
        'roi_y2_pct': roi_y2_pct,
        'conf_threshold': learned_conf,
        'avg_hen_count': avg_hen_count
    })
    return True

@app.route('/upload_reference', methods=['POST'])
def upload_reference():
    file = request.files.get('video') or request.files.get('file')
    if not file:
        return jsonify({"success": False, "error": "No file uploaded"}), 400
    filename = secure_filename(file.filename)
    filepath = os.path.join(app.config['UPLOAD_FOLDER'], filename)
    file.save(filepath)
    
    global reference_settings
    try:
        # Analyze it for parameters synchronously (should be relatively fast for small sample)
        analyze_reference_video(filepath)
        reference_settings['reference_video'] = filename
        
        output_filename = filename.replace(".mp4", "_output.mp4").replace(".MP4", "_output.mp4")
        if "_output" not in output_filename:
            output_filename += "_output.mp4"
            
        def background_process_reference():
            try:
                import sys
                if os.path.abspath('backend') not in sys.path:
                    sys.path.append(os.path.abspath('backend'))
                from app.ai.tracking import process_video
                
                # Process the video; this creates filepath_output.mp4
                process_video(filepath)
            except Exception as e:
                import traceback
                traceback.print_exc()
        
        # Run process_video in the background so upload doesn't hang
        threading.Thread(target=background_process_reference).start()
        
        return jsonify({
            "success": True,
            "filename": output_filename,
            "stats": reference_settings,
            "message": "Video uploaded and is processing in the background."
        })
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500

@app.route('/upload', methods=['POST'])
@app.route('/api/tracker/upload', methods=['POST'])
def upload():
    file = None
    if 'file' in request.files:
        file = request.files['file']
    elif 'video' in request.files:
        file = request.files['video']
    elif len(request.files) > 0:
        file = next(iter(request.files.values()))

    if not file or not getattr(file, 'filename', None):
        return jsonify({"success": False, "error": "No file uploaded"}), 400

    import re
    raw_name = file.filename or "video.mp4"
    clean_name = re.sub(r'[^a-zA-Z0-9_.-]', '_', os.path.basename(raw_name))
    safe_filename = clean_name or f"video_{int(time.time())}.mp4"
    filepath = os.path.join(app.config['UPLOAD_FOLDER'], safe_filename)
    file.save(filepath)

    import shutil
    for extra_d in ['uploads', 'backend/uploads', '../uploads', os.path.join(os.path.dirname(__file__), 'uploads')]:
        try:
            os.makedirs(extra_d, exist_ok=True)
            d_dest = os.path.join(extra_d, safe_filename)
            if os.path.abspath(d_dest) != os.path.abspath(filepath):
                shutil.copy2(filepath, d_dest)
        except Exception:
            pass

    global current_total_count, current_live_count, active_stream_session_id
    current_total_count = 0
    current_live_count = 0
    active_stream_session_id += 1

    return jsonify({"success": True, "filename": safe_filename})

@app.route('/stream/<filename>')
def serve_video(filename):
    return send_from_directory(app.config['UPLOAD_FOLDER'], filename)

@app.route('/start_stream', methods=['POST'])
def start_stream():
    global active_stream
    data = request.get_json() or {}
    video_source = data.get('video_source', 'camera')
    
    if video_source != 'camera':
        video_source = os.path.join(app.config['UPLOAD_FOLDER'], secure_filename(video_source))
        if not os.path.exists(video_source):
            return jsonify({"success": False, "error": "Video file not found"}), 404
            
    active_stream = video_source
    return jsonify({"success": True, "active_stream": active_stream})

@app.route('/stop_stream', methods=['POST'])
def stop_stream():
    global active_stream
    active_stream = None
    return jsonify({"success": True})

@app.route('/stream_status', methods=['GET'])
def stream_status():
    global active_stream
    return jsonify({"active": active_stream is not None, "source": active_stream})

@app.route('/stream_count', methods=['GET'])
@app.route('/api/tracker/stream_count', methods=['GET'])
def get_stream_count():
    global current_total_count, current_live_count, is_video_streaming
    return jsonify({
        "success": True,
        "count": current_total_count,
        "live_count": current_live_count,
        "is_streaming": is_video_streaming   # False = video finished playing
    })

@app.route('/stream_video', methods=['GET'])
def stream_video_route():
    global active_stream
    if not active_stream:
        return "No active stream", 404
        
    return Response(_sync_generate_frames(active_stream, reference_settings if reference_settings.get('reference_video') else None),
                    mimetype='multipart/x-mixed-replace; boundary=frame')

@app.route('/get_reference_settings', methods=['GET'])
def get_reference_settings():
    """Return the current reference video settings."""
    return jsonify({
        "has_reference": reference_settings.get('reference_video') is not None,
        "avg_hen_count": reference_settings.get('avg_hen_count', 0),
        "roi_y1_pct": round(reference_settings.get('roi_y1_pct', 0.15), 3),
        "roi_y2_pct": round(reference_settings.get('roi_y2_pct', 0.85), 3),
        "conf_threshold": round(reference_settings.get('conf_threshold', 0.40), 3)
    })


@app.route('/check_video/<path:filename>', methods=['GET'])
@app.route('/api/tracker/check_video/<path:filename>', methods=['GET'])
def check_video_route(filename):
    import urllib.parse
    import re
    clean_filename = urllib.parse.unquote(filename).strip()
    sanitized_filename = re.sub(r'[^a-zA-Z0-9_.-]', '_', os.path.basename(clean_filename))
    base_name = os.path.splitext(clean_filename)[0].lower()

    search_dirs = [
        app.config.get('UPLOAD_FOLDER', 'uploads'),
        os.path.abspath(os.path.join(os.path.dirname(__file__), "sample_videos")),
        os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "sample_videos")),
        os.path.abspath(os.path.join(os.path.dirname(__file__), "uploads")),
        os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "uploads")),
        os.path.abspath(os.path.join(os.getcwd(), "sample_videos")),
        os.path.abspath(os.path.join(os.getcwd(), "backend", "sample_videos")),
        os.path.abspath(os.path.join(os.getcwd(), "uploads")),
    ]

    for d in search_dirs:
        if not os.path.exists(d):
            continue
        for fname in [clean_filename, sanitized_filename, f"_opt_{clean_filename}", f"_opt_{sanitized_filename}"]:
            p = os.path.join(d, fname)
            if os.path.isfile(p) and os.path.getsize(p) > 1000:
                return jsonify({"success": True, "exists": True, "filename": fname})

    # Prefix / stem match (e.g. dji_20260911145654)
    dji_prefix = base_name[:18] if base_name.startswith('dji_') and len(base_name) >= 18 else None
    for d in search_dirs:
        if not os.path.exists(d):
            continue
        try:
            for item in os.listdir(d):
                p = os.path.join(d, item)
                if os.path.isfile(p) and os.path.splitext(item)[1].lower() in ['.mp4', '.avi', '.mov', '.mkv']:
                    stem = os.path.splitext(item)[0].lower()
                    if stem == base_name or (dji_prefix and stem.startswith(dji_prefix)):
                        return jsonify({"success": True, "exists": True, "filename": item})
        except Exception:
            pass

    return jsonify({"success": True, "exists": False, "filename": clean_filename})


@app.route('/stream/<filename>')
@app.route('/stream_video/<filename>')
@app.route('/api/tracker/stream_video/<filename>')
def stream_video(filename):
    if filename == 'camera':
        if reference_settings.get('reference_video') is not None:
            return Response(generate_frames_with_ref('camera', reference_settings), mimetype='multipart/x-mixed-replace; boundary=frame')
        return Response(generate_frames('camera'), mimetype='multipart/x-mixed-replace; boundary=frame')
        
    filepath = os.path.join(app.config['UPLOAD_FOLDER'], filename)
    if not os.path.exists(filepath):
        possible = [
            os.path.join(app.config['UPLOAD_FOLDER'], filename),
            os.path.abspath(os.path.join(os.path.dirname(__file__), "uploads", filename)),
            os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "uploads", filename)),
            os.path.abspath(os.path.join(os.getcwd(), "uploads", filename)),
            os.path.abspath(os.path.join(os.getcwd(), "backend", "uploads", filename)),
            os.path.abspath(os.path.join(os.path.dirname(__file__), "sample_videos", filename)),
            os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "sample_videos", filename)),
            os.path.abspath(os.path.join(os.getcwd(), "sample_videos", filename)),
            os.path.abspath(os.path.join(os.getcwd(), "backend", "sample_videos", filename)),
            filename,
        ]
        found = next((p for p in possible if os.path.exists(p)), None)
        if found:
            filepath = found
        else:
            return "Video not found", 404
    
    # Use reference-tuned streaming if a reference video was previously analyzed
    if reference_settings.get('reference_video') is not None:
        return Response(
            generate_frames_with_ref(filepath, reference_settings),
            mimetype='multipart/x-mixed-replace; boundary=frame'
        )
    
    return Response(generate_frames(filepath), mimetype='multipart/x-mixed-replace; boundary=frame')



import subprocess

processing_status = {}

@app.route('/process_live_video', methods=['POST'])
def process_live_video():
    data = request.get_json() or {}
    filename = data.get('filename')
    if not filename:
        return jsonify({'success': False, 'error': 'No filename provided'})
        
    filepath = os.path.join(app.config['UPLOAD_FOLDER'], secure_filename(filename))
    if not os.path.exists(filepath):
        return jsonify({'success': False, 'error': 'File not found'})
        
    processing_status[filename] = 'processing'
    
    def background_process():
        try:
            import sys
            if os.path.abspath('backend') not in sys.path:
                sys.path.append(os.path.abspath('backend'))
            from app.ai.tracking import process_video
            
            process_video(filepath)
            
            output_filename = filename.replace('.mp4', '_output.webm').replace('.MP4', '_output.webm')
            if '_output' not in output_filename:
                 output_filename += '_output.webm'
                 
            processing_status[filename] = {'status': 'done', 'url': '/download/' + output_filename}
        except Exception as e:
            import traceback
            traceback.print_exc()
            processing_status[filename] = {'status': 'error', 'error': str(e)}

    threading.Thread(target=background_process).start()
    return jsonify({'success': True, 'status': 'processing'})

@app.route('/check_process_status/<filename>', methods=['GET'])
def check_process_status(filename):
    status = processing_status.get(filename)
    if not status:
        return jsonify({'status': 'not_found'})
    if isinstance(status, str):
        return jsonify({'status': status})
    return jsonify(status)

@app.route('/download/<filename>')
def download_video(filename):
    return send_from_directory(app.config['UPLOAD_FOLDER'], filename)

_flask_live_tracker = None

@app.route('/live_frame', methods=['POST'])
@app.route('/api/tracker/live_frame', methods=['POST'])
def flask_live_frame():
    global _flask_live_tracker
    try:
        if 'frame' not in request.files:
            return jsonify({"success": False, "error": "No frame file uploaded"}), 400
        
        file = request.files['frame']
        frame_number = int(request.form.get('frame_number', 0))
        video_time = float(request.form.get('video_time', 0.0))
        
        if _flask_live_tracker is None:
            import sys
            b_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), 'backend'))
            if b_dir not in sys.path:
                sys.path.insert(0, b_dir)
            from app.ai.optical_tracker import OpticalHenTracker
            _flask_live_tracker = OpticalHenTracker(MODEL_PATH)
            
        raw = file.read()
        np_arr = np.frombuffer(raw, np.uint8)
        img = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
        if img is None:
            return jsonify({"success": False, "error": "Cannot decode frame"}), 400
            
        res = _flask_live_tracker.process_live_frame(img, frame_number, video_time)
        return jsonify(res)
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500

@app.route('/reset', methods=['POST'])
@app.route('/api/tracker/reset', methods=['POST'])
def flask_reset():
    global _flask_live_tracker, current_total_count, current_live_count, is_video_streaming
    current_total_count = 0
    current_live_count = 0
    is_video_streaming = True   # Reset to streaming state for next video
    if _flask_live_tracker is not None:
        _flask_live_tracker.reset_state()
    return jsonify({"success": True})

if __name__ == '__main__':
    import socket
    target_port = int(os.environ.get('PORT', 5000))
    if target_port == 5000:
        s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        if s.connect_ex(('127.0.0.1', 5000)) == 0:
            target_port = 5001
        s.close()
    print(f"Starting GioTag Flask AI Tracking Server on port {target_port}...")
    app.run(host='0.0.0.0', port=target_port, debug=False)


