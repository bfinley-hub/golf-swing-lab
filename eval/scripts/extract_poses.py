#!/usr/bin/env python3
"""Extract MediaPipe PoseLandmarker landmarks for every clip in a manifest, once, and cache them.

Cache: $GOLF_DATA/poses/<model>/<clip_id>.json  (never committed)
Format (matches what the browser app gets from @mediapipe/tasks-vision PoseLandmarker in VIDEO mode):
  {"id", "fps", "width", "height", "model",
   "frames": [ {"t": ms, "landmarks": [[x,y,z,visibility]*33] | null, "world": [[x,y,z,visibility]*33] | null} ]}
Usage: extract_poses.py [manifest.json] [--model full] [--workers 6] [--limit N]
"""
import argparse, json, os, sys
from multiprocessing import Pool

DATA = os.environ.get("GOLF_DATA", "/workspace/golf-swing-data")

def r(v): return round(float(v), 5)

def extract(job):
    clip, model, out_dir = job
    out = os.path.join(out_dir, f"{clip['id']}.json")
    if os.path.exists(out):
        return clip["id"], "cached"
    import cv2, mediapipe as mp
    from mediapipe.tasks import python as mpp
    from mediapipe.tasks.python import vision
    opts = vision.PoseLandmarkerOptions(
        base_options=mpp.BaseOptions(model_asset_path=os.path.join(DATA, "models", f"pose_landmarker_{model}.task")),
        running_mode=vision.RunningMode.VIDEO, num_poses=1,
        min_pose_detection_confidence=0.5, min_pose_presence_confidence=0.5, min_tracking_confidence=0.5)
    cap = cv2.VideoCapture(os.path.join(DATA, clip["video"]))
    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    w, h = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)), int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    frames = []
    with vision.PoseLandmarker.create_from_options(opts) as lm:
        i = 0
        while True:
            ok, img = cap.read()
            if not ok: break
            t = int(round(i * 1000.0 / fps))
            res = lm.detect_for_video(mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(img, cv2.COLOR_BGR2RGB)), t)
            if res.pose_landmarks:
                L = [[r(p.x), r(p.y), r(p.z), r(p.visibility or 0)] for p in res.pose_landmarks[0]]
                W = [[r(p.x), r(p.y), r(p.z), r(p.visibility or 0)] for p in res.pose_world_landmarks[0]] if res.pose_world_landmarks else None
                frames.append({"t": t, "landmarks": L, "world": W})
            else:
                frames.append({"t": t, "landmarks": None, "world": None})
            i += 1
    cap.release()
    tmp = out + ".tmp"
    json.dump({"id": clip["id"], "fps": fps, "width": w, "height": h, "model": f"pose_landmarker_{model}", "frames": frames}, open(tmp, "w"))
    os.replace(tmp, out)
    return clip["id"], f"{len(frames)} frames, {sum(f['landmarks'] is not None for f in frames)} detected"

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("manifest", nargs="?", default=os.path.join(DATA, "manifests", "golfdb_split1_test.json"))
    ap.add_argument("--model", default=os.environ.get("POSE_MODEL", "full"), choices=["lite", "full", "heavy"])
    ap.add_argument("--workers", type=int, default=max(1, (os.cpu_count() or 2) - 2))
    ap.add_argument("--limit", type=int, default=0)
    a = ap.parse_args()
    clips = json.load(open(a.manifest))["clips"]
    if a.limit: clips = clips[: a.limit]
    out_dir = os.path.join(DATA, "poses", a.model); os.makedirs(out_dir, exist_ok=True)
    jobs = [(c, a.model, out_dir) for c in clips if not os.path.exists(os.path.join(out_dir, f"{c['id']}.json"))]
    print(f"{len(clips) - len(jobs)}/{len(clips)} clips already cached in {out_dir}", flush=True)
    if not jobs:
        return
    with Pool(a.workers) as p:
        for n, (cid, msg) in enumerate(p.imap_unordered(extract, jobs), 1):
            print(f"[{n}/{len(jobs)}] clip {cid}: {msg}", flush=True)

if __name__ == "__main__":
    main()
