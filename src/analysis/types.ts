/**
 * Public types for the framework-free swing analysis module.
 * Coordinates follow MediaPipe Pose conventions (33 landmarks).
 */

/** One landmark. For image landmarks x/y are normalized 0..1 (y grows downward). */
export interface Landmark {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
}

/** Pose for one sampled frame, or null when no person was detected. */
export type PoseFrame = {
  /** Optional timestamp (seconds); ignored, samples are assumed evenly spaced at `fps`. */
  t?: number;
  /** 33 normalized image landmarks (MediaPipe PoseLandmarker `landmarks[0]`), or null if no pose. */
  landmarks: Landmark[] | null;
  /** Optional 33 world landmarks in meters, hip-centred (MediaPipe `worldLandmarks[0]`). */
  world?: Landmark[] | null;
} | null;

/** Camera view. 'unknown' is analysed like face-on for events; rotation uses world landmarks if present. */
export type View = 'face-on' | 'down-the-line' | 'unknown';
export type Handedness = 'right' | 'left';

export interface AnalyzeInput {
  /** Evenly spaced pose samples covering the swing (index 0 = first sample). */
  frames: PoseFrame[];
  /**
   * Samples per second of REAL (capture) time. For a 240 fps capture analysed
   * frame-by-frame this is 240; every 2nd frame gives 120.
   */
  fps: number;
  /** Camera view. Defaults to 'face-on'. ('unknown' accepted for the eval contract.) */
  view?: View;
  /** Golfer handedness. Defaults to 'right'. */
  handedness?: Handedness;
  /** Image width / height, so normalized x and y are made isotropic. Defaults to 1. */
  aspect?: number;
}

/** The 8 GolfDB swing events, in order. */
export const EVENT_NAMES = [
  'address',
  'toeUp',
  'midBackswing',
  'top',
  'midDownswing',
  'impact',
  'midFollowThrough',
  'finish',
] as const;
export type EventName = (typeof EVENT_NAMES)[number];

/** The four primary events shown first in the app. */
export const PRIMARY_EVENTS: EventName[] = ['address', 'top', 'impact', 'finish'];

/** Event -> sample index into `frames`. */
export type SwingEvents = Record<EventName, number>;

export interface SwingMetrics {
  /** Backswing duration (address -> top), seconds of real time. */
  backswingSec: number;
  /** Downswing duration (top -> impact), seconds of real time. */
  downswingSec: number;
  /** backswing : downswing (e.g. 3.0 means 3:1). */
  tempoRatio: number;
  /** Same durations in ms (eval contract names). Real time only if `fps` is the capture rate. */
  backswingMs: number;
  downswingMs: number;

  /** Head horizontal shift address->top, in % of torso length. +toward target (face-on) / +toward ball (DTL). */
  headSwayTopPct: number;
  /** Head horizontal shift address->impact, % torso length (same sign convention). */
  headSwayImpactPct: number;
  /** Head vertical shift address->impact, % torso length. + = head moved up. */
  headLiftImpactPct: number;
  /** Largest head displacement from address position between address and impact, % torso length. */
  headMaxMovePct: number;
  /** Head lateral move address->top as % of address shoulder width (eval contract metric, 2D). */
  headSwayPctShoulderWidth: number;

  /** Shoulder turn at top vs address, degrees (single-camera estimate). null if not estimable. */
  shoulderTurnTopDeg: number | null;
  /** Hip turn at top vs address, degrees (single-camera estimate). */
  hipTurnTopDeg: number | null;
  /** Shoulder turn minus hip turn at top, degrees. */
  xFactorTopDeg: number | null;
  /** Hip rotation (open) at impact vs address, degrees (single-camera estimate). */
  hipTurnImpactDeg: number | null;
  /** How turn angles were estimated. */
  turnMethod: 'projection' | 'world' | 'none';

  /** Spine angle from vertical at address, degrees (DTL: forward bend; face-on: tilt away from target). */
  spineAngleAddressDeg: number;
  /** Spine angle from vertical at impact, degrees. */
  spineAngleImpactDeg: number;
  /** impact - address, degrees. DTL: negative = lost forward bend (standing up). */
  spineAngleChangeDeg: number;

  /** Lead arm angle above horizontal at the top, degrees (positive = hands above lead shoulder). */
  leadArmAngleTopDeg: number;
  /** Lead elbow angle at the top, degrees (180 = fully straight). */
  leadElbowTopDeg: number;
  /** Alias of leadElbowTopDeg (eval contract name). */
  leadElbowAngleTopDeg: number;
}

export interface SwingAnalysis {
  events: SwingEvents;
  metrics: SwingMetrics;
  /** 0..1 rough confidence from landmark visibility and sanity checks. */
  confidence: number;
  /** Human-readable cautions (e.g. "timing looks unusual - check capture fps"). */
  warnings: string[];
  /** Free-form diagnostics (eval contract `meta`). */
  meta: Record<string, unknown>;
  /** Diagnostic series (smoothed), useful for charts and the eval harness. */
  series: {
    /** Hand height above hip centre, torso lengths, per sample. */
    handHeight: number[];
    /** Hand speed, torso lengths per real second, per sample. */
    handSpeed: number[];
  };
}
