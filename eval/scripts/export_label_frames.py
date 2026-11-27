#!/usr/bin/env python3
"""Export the ground-truth event frames (address/top/impact/finish by default) of the clips listed in
eval/labels/to_label.json as upscaled PNGs (+ a contact sheet) so a person can hand-measure metrics.
Output: $GOLF_DATA/label_frames/<clip_id>/  (never committed). Optional pose overlay with --pose.
"""
import argparse, json, os
import cv2, numpy as np

DATA = os.environ.get("GOLF_DATA", "/workspace/golf-swing-data")
HERE = os.path.dirname(os.path.abspath(__file__))
EDGES = [(11,12),(11,13),(13,15),(12,14),(14,16),(11,23),(12,24),(23,24),(23,25),(25,27),(24,26),(26,28),(0,11),(0,12)]

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--list", default=os.path.join(HERE, "..", "labels", "to_label.json"))
    ap.add_argument("--events", default="address,top,impact,finish")
    ap.add_argument("--scale", type=int, default=4)
    ap.add_argument("--pose", action="store_true", help="draw cached MediaPipe skeleton")
    a = ap.parse_args()
    want = json.load(open(a.list))["clips"]
    man = {str(c["id"]): c for c in json.load(open(os.path.join(DATA, "manifests", "golfdb_split1_test.json")))["clips"]}
    evs = a.events.split(",")
    for w in want:
        c = man[str(w["id"])]
        out = os.path.join(DATA, "label_frames", str(c["id"])); os.makedirs(out, exist_ok=True)
        pose = None
        pp = os.path.join(DATA, "poses", "full", f"{c['id']}.json")
        if a.pose and os.path.exists(pp): pose = json.load(open(pp))["frames"]
        cap = cv2.VideoCapture(os.path.join(DATA, c["video"]))
        tiles = []
        for e in evs:
            cap.set(cv2.CAP_PROP_POS_FRAMES, c["events"][e]); ok, img = cap.read()
            if not ok: continue
            img = cv2.resize(img, None, fx=a.scale, fy=a.scale, interpolation=cv2.INTER_CUBIC)
            h, wd = img.shape[:2]
            for g in range(0, max(h, wd), 40):  # light grid to help read angles
                cv2.line(img, (g, 0), (g, h), (200, 200, 200), 1); cv2.line(img, (0, g), (wd, g), (200, 200, 200), 1)
            if pose and pose[c["events"][e]]["landmarks"]:
                L = pose[c["events"][e]]["landmarks"]
                for i, j in EDGES:
                    cv2.line(img, (int(L[i][0]*wd), int(L[i][1]*h)), (int(L[j][0]*wd), int(L[j][1]*h)), (0, 255, 0), 2)
            cv2.putText(img, f"{c['id']} {e} f{c['events'][e]}", (8, 24), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 0, 255), 2)
            cv2.imwrite(os.path.join(out, f"{e}.png"), img); tiles.append(img)
        if tiles: cv2.imwrite(os.path.join(out, "sheet.png"), np.hstack(tiles))
        print("wrote", out)

if __name__ == "__main__":
    main()
