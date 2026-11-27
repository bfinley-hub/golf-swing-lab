#!/usr/bin/env python3
"""Source of truth for research/norms.json. Every number here was read from the cited source on 2026-11-27.
good_min/good_max = the source's reported range, or mean ± 1 SD where only mean/SD were published (noted).
null = the source gives no usable range. Never add a number without a source."""
import json

GROBER = ("Grober & Cholewicki, 'Towards a Biomechanical Understanding of Tempo in the Golf Swing' (arXiv physics/0611291, 2006, unrefereed preprint)", "https://arxiv.org/abs/physics/0611291")
TOURTEMPO = ("Novosel & Garrity, Tour Tempo: Golf's Last Secret Finally Revealed (Doubleday, 2004)", "https://books.google.com/books/about/Tour_Tempo.html?id=xFnidV8oLmUC")
TT_SITE = ("Tour Tempo, 'What Your Swing Tempo Numbers Mean'", "https://tourtempo.com/blogs/tips/what-the-numbers-mean")
ZHENG_MF = ("Zheng, Barrentine, Fleisig & Andrews, 'Swing Kinematics for Male and Female Pro Golfers', Int J Sports Med 2008;29:965-970", "https://doi.org/10.1055/s-2008-1038732")
ZHENG_PA = ("Zheng, Barrentine, Fleisig & Andrews, 'Kinematic Analysis of Swing in Pro and Amateur Golfers', Int J Sports Med 2008;29:487-493", "https://doi.org/10.1055/s-2007-989229")
MYERS = ("Myers, Lephart, Tsai, Sell, Smoliga & Jolly, 'The role of upper torso and pelvis rotation in driving performance during the golf swing', J Sports Sci 2008;26(2):181-188", "https://doi.org/10.1080/02640410701373543")
MEISTER = ("Meister, Ladd, Butler, Zhao et al., 'Rotational Biomechanics of the Elite Golf Swing: Benchmarks for Amateurs', J Appl Biomech 2011;27:242-251", "https://doi.org/10.1123/jab.27.3.242")
CHEETHAM = ("Cheetham, Martin, Mottram & St Laurent, 'The importance of stretching the X-Factor in the downswing of golf: the X-Factor Stretch' (2001)", "https://www.philcheetham.com/wp-content/uploads/2011/11/Stretching-the-X-Factor-Paper.pdf")
BYRNE = ("Byrne & Kenny, 'Kinematic differences between high and low handicap golfers', ISBS 2008 (Univ. of Limerick)", "https://doi.org/10.34961/7221")
GOLFTEC = ("Clearwater (GOLFTEC), 'Swing By Numbers: New Study Unlocks 6 Swing Secrets' (SwingTRU Motion Study), Golf Digest, 2017", "https://www.golfdigest.com/story/swing-by-numbers-new-study-unlocks-6-swing-secrets")
SCIREP = ("'An evaluation of temporal and club angle parameters during golf swings using low cost video analyses packages', Scientific Reports 2022;12:14012", "https://doi.org/10.1038/s41598-022-17175-2")

def n(metric, unit, lo, hi, pop, method, src, notes, mean=None, sd=None, app_metric=None, use_for_feedback=True):
    return {"metric": metric, "unit": unit, "good_min": lo, "good_max": hi, "population": pop, "method": method,
            "source_title": src[0], "source_url": src[1], "notes": notes, "mean": mean, "sd": sd,
            "app_metric": app_metric, "use_for_feedback": use_for_feedback}

NORMS = [
  # --- tempo ---
  n("tempo_ratio", "ratio (backswing time / downswing time)", 2.5, 3.5, "12 playing professionals (plus 13 teaching pros/good amateurs and 18 other golfers, all averaging ~3.0 but with wider spread)",
    "shaft-mounted accelerometers, ~250 Hz, 10-20 five-iron swings per golfer", GROBER,
    "Pros' per-golfer means fall between 2.5 and 3.5, average near 3.0, read off Fig. 1 (no group mean/SD tables). What separated pros was low swing-to-swing variability, not the mean ratio.", mean=3.0, app_metric="tempoRatio"),
  n("tempo_ratio", "ratio", 3.0, 3.0, "tour professionals (video of PGA/LPGA players)", "frame counting on 30 fps video", TOURTEMPO,
    "Book reports ~3:1 for nearly all champions studied, tempos from 21/7 to 30/10 frames (per Grober's summary). 30 fps quantization makes every value look exactly 3.0; use Grober's 2.5-3.5 band for scoring.", mean=3.0, app_metric="tempoRatio", use_for_feedback=False),
  n("tempo_ratio", "ratio", None, None, "12 golfers of mixed skill", "2D low-cost video apps vs 3D Vicon", SCIREP,
    "Reported ~2:1 (backswing 0.97+/-0.21 s, downswing 0.45+/-0.12 s). Conflicts with the 3:1 literature; likely event-definition differences (start/top). Shown for context only.", mean=2.0, app_metric="tempoRatio", use_for_feedback=False),
  n("backswing_time", "s", 0.7, 0.8, "12 playing professionals", "shaft accelerometers ~250 Hz", GROBER,
    "Pros' backswing durations cluster around 0.7-0.8 s (= 21-24 frames at 30 fps).", app_metric="backswingMs (/1000)"),
  n("downswing_time", "s", 0.20, 0.33, "tour professionals", "frame counting at 30 fps", TT_SITE,
    "Tour Tempo's full-swing tempos 18/6 ... 30/10 = 6-10 downswing frames at 30 fps = 0.20-0.33 s. Grober reports one PGA Tour pro at 248+/-4 ms.", app_metric="downswingMs (/1000)"),
  # --- rotation at top ---
  n("shoulder_turn_top", "deg", 92, 108, "25 PGA Tour professionals (male)", "optoelectronic 3D motion capture, 240 Hz; shoulder orientation at peak of backswing", ZHENG_MF,
    "Mean 100 +/- 8 deg (range = mean +/- 1 SD). LPGA (n=25): 109 +/- 7.", mean=100, sd=8, app_metric="shoulderTurnTopDeg"),
  n("shoulder_turn_top", "deg", None, None, "100 male golfers, USGA hcp 8.1 +/- 7.3, split by ball velocity", "3D optical mocap (Peak Motus, 8 cameras, 200 Hz); upper-torso rotation at top, own driver", MYERS,
    "Upper torso rotation at top: 94.0 +/- 13.5 (low ball velocity, hcp 15.1), 97.0 +/- 20.2 (medium, hcp 7.8), 104.0 +/- 10.3 (high, hcp 1.8). Group difference not significant (p=0.264).", app_metric="shoulderTurnTopDeg", use_for_feedback=False),
  n("pelvis_turn_top", "deg", 35, 49, "25 PGA Tour professionals (male)", "optoelectronic 3D, 240 Hz; pelvis orientation at peak of backswing", ZHENG_MF,
    "Mean 42 +/- 7 deg (mean +/- 1 SD). LPGA: 49 +/- 8.", mean=42, sd=7, app_metric="hipTurnTopDeg"),
  n("pelvis_turn_top", "deg", None, None, "100 male golfers by ball velocity (see above)", "3D optical mocap (Peak Motus, 8 cameras, 200 Hz), own driver", MYERS,
    "Pelvic rotation at top: 49.8 +/- 11.4 (low), 47.5 +/- 17.4 (medium), 44.9 +/- 10.3 (high ball velocity). Not significant (p=0.660): better players did NOT turn the pelvis more.", app_metric="hipTurnTopDeg", use_for_feedback=False),
  n("x_factor_top", "deg", 52, 66, "25 PGA Tour professionals (male)", "optoelectronic 3D, 240 Hz; trunk rotation (shoulder vs pelvis vector, transverse plane) at peak of backswing", ZHENG_MF,
    "Mean 59 +/- 7 deg (mean +/- 1 SD); LPGA 59 +/- 9. Zheng 2008 pro-vs-amateur study: pros 60 +/- 7 (largest of 4 skill groups).", mean=59, sd=7, app_metric="xFactorTopDeg"),
  n("x_factor_top", "deg", 51, 67, "14 male golfers with high ball velocity (hcp 1.8 +/- 3.2)", "3D optical mocap (Peak Motus, 8 cameras, 200 Hz), own driver; torso-pelvic separation at top", MYERS,
    "59.1 +/- 8.2 for high-velocity group vs 49.5 +/- 9.6 (medium) and 44.2 +/- 7.7 (low); significant (p<0.0001). Range = mean +/- 1 SD of the high group.", mean=59.1, sd=8.2, app_metric="xFactorTopDeg"),
  n("x_factor_peak", "deg", 52, 60, "10 male professionals, 5-iron", "3D optical mocap 240 Hz (42 markers)", MEISTER,
    "Peak X-factor 52 +/- 4 (easy), 54 +/- 4 (medium), 56 +/- 4 (hard swings); peak occurs in early downswing, not at the top. Peak upper-torso 94-99 +/- 6, peak pelvis 44-46 +/- 6.", mean=56, sd=4, use_for_feedback=False),
  n("x_factor_stretch", "% increase from top to peak", None, None, "10 highly skilled (hcp 0 or better + 1 long-drive champion) vs 9 less skilled (hcp >= 15)", "3D electromagnetic tracking (Polhemus Fastrak, SkillTec 3D-Golf)", CHEETHAM,
    "X-factor grew 19% from top to early-downswing peak in skilled vs 13% in less skilled (p=.02). X-factor at the top was 11% higher in skilled players but NOT significant (p=0.326). Example: 60.1 deg at top -> 73.5 deg peak. Not yet an app metric.", use_for_feedback=False),
  # --- head / sway ---
  n("head_lateral_move_top", "mm", 25, 84, "4 low-handicap male amateurs (hcp 4.5 +/- 0.5)", "3D optical mocap 200 Hz (29 markers), driver; head displacement from address, x-axis", BYRNE,
    "54.66 +/- 29.56 mm at top (range = mean +/- 1 SD). Higher-handicap group (17.8): 123.68 +/- 17.22 mm. At impact low-hcp -31.18 +/- 8.89 mm vs +52.33 for high hcp. Direction sign not defined in the paper; tiny sample (preliminary). Needs real-world scale (cm) from the app.", mean=54.66, sd=29.56, app_metric="headSwayCm (x10)"),
  n("hip_sway_top", "in (toward target, tailbone reference)", None, None, "tour pros vs high-handicappers (shoot 100+), ~30,000 golfers total", "GOLFTEC proprietary motion sensors (SwingTRU study)", GOLFTEC,
    "Pros' hips move 3.9 in toward target at the top vs 2.55 in for high handicaps; at impact pros 1.6 in toward target vs 0.4 in away. Means only, no spread; commercial study, not peer reviewed.", mean=3.9, use_for_feedback=False),
  n("shoulder_tilt_top", "deg", None, None, "tour pros vs high-handicappers", "GOLFTEC proprietary motion sensors", GOLFTEC,
    "Pros 36 deg downward lead-shoulder tilt at top vs 29.6 for high handicaps. Impact: 39 vs 27.5 deg; hip turn at impact 36 vs 19.5 deg open.", mean=36, use_for_feedback=False),
  # --- posture ---
  n("trunk_forward_tilt_address", "deg", 31, 39, "25 PGA Tour professionals", "optoelectronic 3D, 240 Hz", ZHENG_MF, "35 +/- 4 (mean +/- 1 SD). LPGA 32 +/- 4.", mean=35, sd=4, use_for_feedback=False),
  n("trunk_forward_tilt_top", "deg", 27, 35, "25 PGA Tour professionals", "optoelectronic 3D, 240 Hz", ZHENG_MF, "31 +/- 4 (mean +/- 1 SD). LPGA 25 +/- 4. At ball contact: PGA 33 +/- 3.", mean=31, sd=4, use_for_feedback=False),
  n("spine_angle_change_address_to_top", "deg", None, None, "25 PGA Tour professionals", "derived from Zheng 2008 group means (35 -> 31 -> 33)", ZHENG_MF,
    "GAP: no source found that publishes a range for the change itself. Group means imply pros lose ~4 deg of forward tilt by the top and ~2 deg by impact. App 2D spine angle (DTL) is not the same quantity as 3D trunk forward tilt.", mean=-4, app_metric="spineAngleChangeDeg", use_for_feedback=False),
  # --- lead arm ---
  n("lead_elbow_flexion_top", "deg (0 = straight)", 48, 64, "25 PGA Tour professionals", "optoelectronic 3D, 240 Hz; left (lead) elbow flexion at peak of backswing", ZHENG_MF,
    "56 +/- 8 (mean +/- 1 SD); address 28 +/- 6. Marker-model angle: pros are NOT at 0 deg ('perfectly straight'). Interior-angle equivalent ~124 deg. 2D elbow angles from a phone will differ; treat as context until validated.", mean=56, sd=8, app_metric="180 - leadElbowAngleTopDeg", use_for_feedback=False),
  n("lead_arm_to_trunk_top", "deg", 87, 97, "25 PGA Tour professionals", "optoelectronic 3D, 240 Hz", ZHENG_MF, "92 +/- 5 (mean +/- 1 SD); left shoulder horizontal adduction 126 +/- 7.", mean=92, sd=5, use_for_feedback=False),
  n("lead_shoulder_horizontal_adduction_top", "deg", 119, 131, "18 male professionals (vs low/mid/high handicap groups)", "optoelectronic 3D, 240 fps", ZHENG_PA, "125 +/- 6 (mean +/- 1 SD), largest of the four skill groups.", mean=125, sd=6, use_for_feedback=False),
]

if __name__ == "__main__":
    json.dump({"retrieved": "2026-11-27", "schema": ["metric","unit","good_min","good_max","population","method","source_title","source_url","notes"],
               "extra_fields": {"mean": "reported mean", "sd": "reported SD", "app_metric": "matching key in eval/src/contract.ts SwingMetrics",
                                "use_for_feedback": "true only where the range is from a primary measurement and maps to an app metric"},
               "norms": NORMS}, open("norms.json", "w"), indent=1)
    print(len(NORMS), "norms written")
