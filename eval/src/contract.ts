/**
 * The interface the eval harness expects from the app's analysis module (`src/analysis` on main).
 * The app module must export `analyzeSwing(input: AnalysisInput): AnalysisResult | Promise<AnalysisResult>`
 * (adapters for other names can be added in loadAnalysis.ts).
 *
 * Landmarks are exactly what @mediapipe/tasks-vision PoseLandmarker returns (33 points, normalized image
 * coords x,y in [0,1], y down; z relative depth; visibility). `world` = poseWorldLandmarks (meters, hip-centred).
 */
export interface Landmark { x: number; y: number; z: number; visibility?: number }
export interface PoseFrame { t: number; landmarks: Landmark[] | null; world?: Landmark[] | null }
export type CameraView = "face-on" | "down-the-line" | "unknown";
export interface AnalysisInput {
  frames: PoseFrame[];
  fps: number;                 // playback fps of the clip. For slow-motion clips this is NOT real time.
  view?: CameraView;
  handedness?: "right" | "left";
}
export const EVENT_NAMES = ["address", "toeUp", "midBackswing", "top", "midDownswing", "impact", "midFollowThrough", "finish"] as const;
export type EventName = (typeof EVENT_NAMES)[number];
export type SwingEvents = Record<EventName, number | null>;   // frame index into input.frames, null = not found
export interface SwingMetrics {
  tempoRatio?: number;                // backswing time / downswing time (address->top / top->impact)
  backswingMs?: number;
  downswingMs?: number;
  headSwayPctShoulderWidth?: number;  // head lateral move address->top, % of address shoulder width (2D)
  headSwayCm?: number;
  shoulderTurnTopDeg?: number;
  hipTurnTopDeg?: number;
  xFactorTopDeg?: number;
  spineAngleChangeDeg?: number;       // address->top (or ->impact), 2D
  leadElbowAngleTopDeg?: number;      // interior angle at lead elbow at top (180 = straight)
  [k: string]: number | undefined;
}
export interface AnalysisResult { events: SwingEvents; metrics: SwingMetrics; meta?: Record<string, unknown> }
