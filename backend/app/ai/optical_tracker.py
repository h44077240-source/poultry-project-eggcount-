import time
import math
import threading
import traceback
import cv2
import numpy as np
import os
import torch

from app.ai.comb_detector import extract_combs, compute_iou, check_comb_overlap

class OpticalHenTracker:
    def __init__(self, model_path=None):
        self.MODEL_PATH = model_path
        self.DEVICE = 0 if torch.cuda.is_available() else "cpu"
        
        # Load model via flask_app or shared singleton
        try:
            import flask_app
            self.model = flask_app.get_tracking_model()
        except Exception:
            self.model = None

        if self.model is None:
            from app.ai.shared_model import get_shared_model
            self.model = get_shared_model(model_path)
            
        self.state_lock = threading.RLock()
        self.reset_state()

    def reset_state(self):
        with self.state_lock:
            self.hens = {}
            self.next_hen_number = 1
            self.max_total_hens = 0
            self.latest_detections = []
            self.latest_frame_number = 0
            self.latest_video_time = 0.0
            self.total_inference_count = 0
            self.ai_fps = 30.0

    def process_live_frame(self, frame, frame_number, video_time):
        t0 = time.time()
        fh, fw = frame.shape[:2]

        with self.state_lock:
            self.latest_frame_number = frame_number
            self.latest_video_time = video_time
            self.total_inference_count += 1

            candidates = extract_combs(frame, self.model, conf_thresh=0.035, imgsz=480)

            # 1. Initial Seeding if no active hens
            if len(self.hens) == 0 and len(candidates) > 0:
                # Sort bottom-to-top ("killa irunthu mela") so Hen #1 is at bottom cage row
                candidates.sort(key=lambda d: (-d["center"][1] * 2.0 + d["center"][0]))
                for d in candidates:
                    hid = self.next_hen_number
                    self.next_hen_number += 1
                    self.hens[hid] = {
                        "box": list(d["box"]),
                        "center": d["center"],
                        "lost": 0,
                        "hits": 3,
                        "conf": d["conf"]
                    }
                self.max_total_hens = max(self.max_total_hens, len(self.hens))
            elif len(candidates) > 0:
                # 2. Match with existing active hens
                used_dets = set()
                used_hens = set()
                matches = []

                for det_idx, det in enumerate(candidates):
                    cx, cy = det["center"]
                    for hid, hdata in self.hens.items():
                        if hdata["lost"] > 6:
                            continue
                        hx, hy = hdata["center"]
                        dist = math.hypot(cx - hx, cy - hy)
                        iou = compute_iou(hdata["box"], det["box"])
                        if dist <= 55.0 or (dist <= 75.0 and iou >= 0.15):
                            cost = (1.0 - iou) * 0.4 + (dist / 55.0) * 0.6
                            matches.append((cost, det_idx, hid))

                matches.sort(key=lambda m: m[0])
                for cost, det_idx, hid in matches:
                    if det_idx in used_dets or hid in used_hens:
                        continue
                    used_dets.add(det_idx)
                    used_hens.add(hid)
                    det = candidates[det_idx]
                    nb = det["box"]
                    det_cx, det_cy = det["center"]
                    old_cx, old_cy = self.hens[hid]["center"]
                    old_b = self.hens[hid]["box"]

                    # Smooth position & box follow without jitter
                    SMOOTH = 0.65
                    SMOOTH_INV = 0.35
                    self.hens[hid]["box"] = [
                        SMOOTH * nb[0] + SMOOTH_INV * old_b[0],
                        SMOOTH * nb[1] + SMOOTH_INV * old_b[1],
                        SMOOTH * nb[2] + SMOOTH_INV * old_b[2],
                        SMOOTH * nb[3] + SMOOTH_INV * old_b[3]
                    ]
                    self.hens[hid]["center"] = (SMOOTH * det_cx + SMOOTH_INV * old_cx, SMOOTH * det_cy + SMOOTH_INV * old_cy)
                    self.hens[hid]["lost"] = 0
                    self.hens[hid]["hits"] += 1
                    self.hens[hid]["conf"] = det["conf"]

                # Unmatched existing hens lost count
                for hid, hdata in self.hens.items():
                    if hid not in used_hens:
                        hdata["lost"] += 1

                # Unmatched candidate combs -> register new hens
                for det_idx, det in enumerate(candidates):
                    if det_idx in used_dets:
                        continue
                    cx, cy = det["center"]
                    # Reject if near ANY active hen to prevent duplicate counts
                    if any(math.hypot(cx - h["center"][0], cy - h["center"][1]) < 12.0 or compute_iou(det["box"], h["box"]) > 0.40 for h in self.hens.values() if h["lost"] <= 3):
                        continue
                    hid = self.next_hen_number
                    self.next_hen_number += 1
                    self.hens[hid] = {
                        "box": list(det["box"]),
                        "center": (cx, cy),
                        "lost": 0,
                        "hits": 1,
                        "conf": det["conf"]
                    }

            # Cleanly retire hens lost for more than 6 frames
            for hid in list(self.hens.keys()):
                if self.hens[hid]["lost"] > 6:
                    del self.hens[hid]

            self.max_total_hens = max(self.max_total_hens, self.next_hen_number - 1)

            # Collect visible detections (lost <= 2 for flicker-free display)
            visible_hens = [hid for hid, d in self.hens.items() if d["lost"] <= 2]
            visible_hens.sort(key=lambda hid: hid)

            out_detections = []
            for hid in visible_hens:
                d = self.hens[hid]
                b = d["box"]
                x1 = int(max(0, min(fw - 1, b[0])))
                y1 = int(max(0, min(fh - 1, b[1])))
                x2 = int(max(0, min(fw - 1, b[2])))
                y2 = int(max(0, min(fh - 1, b[3])))
                if x2 - x1 < 2 or y2 - y1 < 2:
                    continue
                out_detections.append({
                    "hen_number": hid,
                    "track_id": hid,
                    "box": [x1, y1, x2, y2],
                    "confidence": float(round(d.get("conf", 0.85), 2)),
                    "predicted": False
                })

            out_detections.sort(key=lambda d: d["hen_number"])
            self.latest_detections = out_detections

            dt = time.time() - t0
            fps = 1.0 / max(0.001, dt)
            self.ai_fps = fps

            return {
                "success": True,
                "busy": False,
                "video_time": video_time,
                "frame_width": fw,
                "frame_height": fh,
                "detections": out_detections,
                "total_hens": self.max_total_hens,
                "visible_hens": len(out_detections),
                "ai_frames": self.total_inference_count,
                "ai_fps": round(fps, 1)
            }
