# Pro reference swings and datasets: sources and licensing

The repo is **public**. Nothing listed here is committed: no videos, frames, or dataset files. Only links, ids and
our own derived numbers (e.g. scores) go in git. Downloaded data lives in `$GOLF_DATA` (default
`/workspace/golf-swing-data`), which is gitignored.

## Datasets

| source | what | license / terms | how we use it |
|---|---|---|---|
| [GolfDB](https://github.com/wmcnally/golfdb) ([paper, CVPRW 2019](https://arxiv.org/abs/1903.06528)) | 1,400 swings from 580 YouTube videos of pro golfers. 8 labeled events, bbox, view (face-on / down-the-line / other), club, player, sex, slow-motion flag. 4 splits. Preprocessed 160×160 clips (`videos_160`, 699 MB, Google Drive link in README) | Code and annotations: **CC BY-NC 4.0**. Underlying footage: YouTube, copyright of the owners | **Evaluation only.** Split 1 (350 clips) = test set. Split 2 (350) = dev/tuning set. Never train or ship weights on it (non-commercial terms, in case the app is ever sold). Cite McNally et al. 2019 |
| [GolfPose / GolfSwing](https://github.com/MingHanLee/GolfPose) (ICPR 2024) | 2D/3D golfer + club keypoints | Custom EULA. Access only by emailing the authors; no redistribution | Not used. Getting it needs an email request, and nobody gets contacted without Ben's OK. Worth asking later for club-keypoint ground truth |
| [Wikimedia Commons: Swing (golf)](https://commons.wikimedia.org/wiki/Category:Swing_(golf)) | A handful of amateur swing videos, some slow motion | Per-file CC licenses (check each file) | Optional extra test clips with a permissive license. Not downloaded yet |

## Pro reference swings (for side-by-side comparison in the app)

| source | licensing | notes |
|---|---|---|
| GolfDB clips (PGA/LPGA players, face-on and DTL, many slow-motion) | CC BY-NC labels; YouTube footage is copyrighted | OK for private, local, non-commercial comparison on Ben's phone if he loads them himself. Do **not** bundle them in the app or the repo |
| Official tour YouTube channels (PGA TOUR, LPGA, DP World Tour "slow motion swing" uploads) | Standard YouTube license: view on YouTube only, no download or redistribution | Link out from the app ("watch reference"), never embed copies |
| Golf Digest / Golf Monthly swing sequences | Copyrighted editorial | Reference reading only |
| Ben's own best swings | Ben's | The best long-term reference: compare against his own "good day" swings |
| Pose-only references (landmark JSON from GolfDB clips) | Derived from CC BY-NC labels + copyrighted video. Treat as non-commercial | Could ship a few anonymized landmark sequences as reference *overlays* in a non-commercial build. Decide with Ben first |

## Biomechanics literature
See [NORMS.md](NORMS.md) for the cited norms and the gaps.

## MediaPipe models
`pose_landmarker_{lite,full,heavy}.task` from Google's MediaPipe model storage, **Apache 2.0**. Downloaded by
`eval/scripts/fetch_golfdb.sh`; not committed.
