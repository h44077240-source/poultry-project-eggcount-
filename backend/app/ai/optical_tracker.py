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
            self.tentative_hens = {}
            self.next_hen_number = 1
            self.next_tentative_id = 1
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

            # High-precision comb extractor: conf_thresh=0.045 paired with strict biological crimson filter
            candidates = extract_combs(frame, self.model, conf_thresh=0.045, imgsz=480)

            used_dets = set()
            used_hens = set()
            matches = []

            # 1. Match candidates with existing confirmed active hens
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

            # Unmatched confirmed hens get lost count
            for hid, hdata in self.hens.items():
                if hid not in used_hens:
                    hdata["lost"] += 1

            # 2. Match remaining unmatched candidates with tentative tracks
            # MULTI-FRAME CONFIRMATION:
            # Prevents random objects, benches, chairs, or momentary glares from becoming boxes!
            # Requires at least 2 consistent frame hits to promote to confirmed permanent hen!
            updated_tentative = set()
            for det_idx, det in enumerate(candidates):
                if det_idx in used_dets:
                    continue
                cx, cy = det["center"]

                # Reject if near ANY active confirmed hen (prevent duplicate counts)
                if any(math.hypot(cx - h["center"][0], cy - h["center"][1]) < 14.0 or compute_iou(det["box"], h["box"]) > 0.40 for h in self.hens.values() if h["lost"] <= 3):
                    continue

                best_tid = None
                best_tdist = 40.0
                for tid, tdata in self.tentative_hens.items():
                    tdist = math.hypot(cx - tdata["center"][0], cy - tdata["center"][1])
                    if tdist < best_tdist:
                        best_tdist = tdist
                        best_tid = tid

                if best_tid is not None:
                    updated_tentative.add(best_tid)
                    t = self.tentative_hens[best_tid]
                    t["hits"] += 1
                    t["lost"] = 0
                    t["center"] = det["center"]
                    t["box"] = list(det["box"])
                    t["conf"] = det["conf"]

                    # Promote to permanent confirmed hen on 2 consistent hits (or high conf on initial frame 0)
                    if t["hits"] >= 2 or (frame_number == 0 and det["conf"] >= 0.22):
                        hid = self.next_hen_number
                        self.next_hen_number += 1
                        self.hens[hid] = {
                            "box": list(det["box"]),
                            "center": det["center"],
                            "lost": 0,
                            "hits": t["hits"],
                            "conf": det["conf"]
                        }
                        del self.tentative_hens[best_tid]
                else:
                    # All new proposals start as tentative; never instant promotion
                    tid = self.next_tentative_id
                    self.next_tentative_id += 1
                    self.tentative_hens[tid] = {
                        "box": list(det["box"]),
                        "center": (cx, cy),
                        "lost": 0,
                        "hits": 1,
                        "conf": det["conf"]
                    }
                    updated_tentative.add(tid)

            # Clean tentative tracks that don't get confirmed
            for tid in list(self.tentative_hens.keys()):
                if tid not in updated_tentative:
                    self.tentative_hens[tid]["lost"] += 1
                    if self.tentative_hens[tid]["lost"] >= 2:
                        del self.tentative_hens[tid]

            # Cleanly retire confirmed hens lost for more than 6 frames
            for hid in list(self.hens.keys()):
                if self.hens[hid]["lost"] > 6:
                    del self.hens[hid]

            # Total hens equals highest confirmed count
            self.max_total_hens = max(self.max_total_hens, self.next_hen_number - 1)

            # Collect visible detections (ONLY confirmed hens with hits >= 2 and lost <= 2)
            visible_hens = [hid for hid, d in self.hens.items() if d.get("hits", 0) >= 2 and d["lost"] <= 2]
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

            # ─── DRAW IDENTICAL OPENCV ANNOTATIONS DIRECTLY ON FRAME ───
            display = frame.copy()
            ZONE_X1 = int(0.01 * fw)
            ZONE_Y1 = int(0.04 * fh)
            ZONE_X2 = int(0.99 * fw)
            ZONE_Y2 = int(0.96 * fh)

            zone_overlay = display.copy()
            cv2.rectangle(zone_overlay, (0, 0), (fw, ZONE_Y1), (0, 0, 0), -1)
            cv2.rectangle(zone_overlay, (0, ZONE_Y2), (fw, fh), (0, 0, 0), -1)
            cv2.rectangle(zone_overlay, (0, ZONE_Y1), (ZONE_X1, ZONE_Y2), (0, 0, 0), -1)
            cv2.rectangle(zone_overlay, (ZONE_X2, ZONE_Y1), (fw, ZONE_Y2), (0, 0, 0), -1)
            cv2.addWeighted(zone_overlay, 0.25, display, 0.75, 0, display)

            # Zone yellow border & label
            cv2.rectangle(display, (ZONE_X1, ZONE_Y1), (ZONE_X2, ZONE_Y2), (0, 240, 255), 2)
            cv2.putText(display, "DETECTION ZONE", (ZONE_X1 + 6, ZONE_Y1 + 16), cv2.FONT_HERSHEY_SIMPLEX, 0.40, (0, 240, 255), 1, cv2.LINE_AA)

            # Render Hen Head Bounding Boxes with permanent unique sequential IDs
            for det in out_detections:
                x1, y1, x2, y2 = det["box"]
                hid = det["hen_number"]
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
                badge_x2 = min(fw - 1, x1 + tw + 6)
                cv2.rectangle(display, (badge_x1, badge_y1), (badge_x2, badge_y2), (0, 255, 0), -1)
                cv2.putText(display, lbl_text, (badge_x1 + 3, badge_y2 - 2), cv2.FONT_HERSHEY_SIMPLEX, 0.35, (0, 0, 0), 1, cv2.LINE_AA)

            # Top-Left Telemetry HUD
            cv2.rectangle(display, (8, 12), (210, 78), (0, 0, 0), -1)
            cv2.rectangle(display, (8, 12), (210, 78), (0, 255, 0), 1)
            cv2.putText(display, f"TIME: {video_time:.1f}s", (14, 28), cv2.FONT_HERSHEY_SIMPLEX, 0.40, (220, 220, 220), 1, cv2.LINE_AA)
            cv2.putText(display, f"LIVE COMBS: {len(out_detections)}", (14, 48), cv2.FONT_HERSHEY_SIMPLEX, 0.44, (0, 255, 0), 2, cv2.LINE_AA)
            cv2.putText(display, f"TOTAL COUNTED: {self.max_total_hens}", (14, 68), cv2.FONT_HERSHEY_SIMPLEX, 0.46, (0, 215, 255), 2, cv2.LINE_AA)

            annotated_frame = None
            try:
                ret, buf = cv2.imencode('.jpg', display, [int(cv2.IMWRITE_JPEG_QUALITY), 65])
                if ret:
                    import base64
                    annotated_frame = "data:image/jpeg;base64," + base64.b64encode(buf.tobytes()).decode('ascii')
            except Exception:
                pass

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
                "ai_fps": round(fps, 1),
                "annotated_frame": annotated_frame
            }
