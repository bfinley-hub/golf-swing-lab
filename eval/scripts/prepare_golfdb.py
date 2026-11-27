#!/usr/bin/env python3
"""Build the GolfDB eval manifest (split 1 test set) from the official annotations.

Data is NOT committed (GolfDB is CC BY-NC 4.0). Everything lives under $GOLF_DATA
(default /workspace/golf-swing-data). Run fetch_golfdb.sh first.

Output: $GOLF_DATA/manifests/golfdb_split1_test.json
"""
import json, os, sys
import pandas as pd
import cv2

DATA = os.environ.get("GOLF_DATA", "/workspace/golf-swing-data")
SPLIT = int(os.environ.get("GOLFDB_SPLIT", "1"))
EVENT_NAMES = ["address", "toeUp", "midBackswing", "top", "midDownswing", "impact", "midFollowThrough", "finish"]

def main():
    pkl = os.path.join(DATA, "golfdb", "data", "golfDB.pkl")
    if not os.path.exists(pkl):
        sys.exit(f"missing {pkl}; run eval/scripts/fetch_golfdb.sh")
    df = pd.read_pickle(pkl)
    test = df[df["split"] == SPLIT]
    clips = []
    for _, a in test.iterrows():
        ev = [int(x) for x in a["events"]]
        # videos_160 clips start at events[0] (the clip start) and end at events[-1].
        rel = [e - ev[0] for e in ev]
        vid = os.path.join(DATA, "videos_160", f"{int(a['id'])}.mp4")
        cap = cv2.VideoCapture(vid)
        fps = cap.get(cv2.CAP_PROP_FPS) if cap.isOpened() else None
        n = int(cap.get(cv2.CAP_PROP_FRAME_COUNT)) if cap.isOpened() else None
        cap.release()
        clips.append({
            "id": int(a["id"]),
            "youtube_id": a["youtube_id"],
            "player": a["player"],
            "sex": a["sex"],
            "club": a["club"],
            "view": a["view"],            # face-on | down-the-line | other
            "slow": bool(int(a["slow"])),  # 1 = slow-motion footage (fps metadata != real time)
            "video": os.path.relpath(vid, DATA),
            "fps": fps,
            "frame_count": n,
            # 8 labeled events, frame index within the videos_160 clip (0-based)
            "events": dict(zip(EVENT_NAMES, rel[1:9])),
        })
    out_dir = os.path.join(DATA, "manifests"); os.makedirs(out_dir, exist_ok=True)
    out = os.path.join(out_dir, f"golfdb_split{SPLIT}_test.json")
    json.dump({"dataset": "GolfDB", "license": "CC BY-NC 4.0 (evaluation only)", "split": SPLIT,
               "event_names": EVENT_NAMES, "clips": clips}, open(out, "w"), indent=1)
    from collections import Counter
    print(f"wrote {out}: {len(clips)} clips")
    print("view:", dict(Counter(c['view'] for c in clips)), "slow:", dict(Counter(c['slow'] for c in clips)))

if __name__ == "__main__":
    main()
