/**
 * Eval harness: runs the analysis module over cached pose landmarks and scores it.
 *   npm run eval                     # GolfDB split-1 test set, appends a row to SCOREBOARD.md
 *   npm run eval -- --limit 20 --no-scoreboard --note "quick check"
 *   ANALYSIS_USE_STUB=1 ANALYSIS_STUB=prior npm run eval   # force the stub
 */
import { readFileSync, existsSync, mkdirSync, writeFileSync, appendFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execSync } from "node:child_process";
import { EVENT_NAMES, type EventName, type PoseFrame, type CameraView } from "./contract.js";
import { loadAnalysis } from "./loadAnalysis.js";
import { scoreClip, aggregate, type ClipScore } from "./score.js";

const here = dirname(fileURLToPath(import.meta.url));
const DATA = process.env.GOLF_DATA ?? "/workspace/golf-swing-data";
const args = process.argv.slice(2);
const opt = (k: string, d?: string) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const flag = (k: string) => args.includes(k);

const SET = opt("--set", "golfdb_split1_test")!;
const MODEL = opt("--model", process.env.POSE_MODEL ?? "full")!;
const LIMIT = Number(opt("--limit", "0"));
const NOTE = opt("--note", "")!;

type ManifestClip = { id: number | string; view: string; slow: boolean; club?: string; fps: number; capture_fps?: number; frame_count: number; events: Record<EventName, number> };

function git(cmd: string) { try { return execSync(`git ${cmd}`, { cwd: resolve(here, "../.."), stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch { return "?"; } }

async function main() {
  const manifestPath = join(DATA, "manifests", `${SET}.json`);
  if (!existsSync(manifestPath)) throw new Error(`missing ${manifestPath}. Run: npm run prepare`);
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  let clips: ManifestClip[] = manifest.clips;
  if (LIMIT) clips = clips.slice(0, LIMIT);

  const labelsPath = join(DATA, "labels", "metrics_labels.json");
  const labels: Record<string, Record<string, number>> = existsSync(labelsPath)
    ? Object.fromEntries((JSON.parse(readFileSync(labelsPath, "utf8")).clips ?? []).map((c: any) => [String(c.id), c.metrics]))
    : {};

  const { fn, source } = await loadAnalysis();
  const scores: ClipScore[] = [];
  let missingPose = 0;
  const t0 = Date.now();
  for (const c of clips) {
    const posePath = join(DATA, "poses", MODEL, `${c.id}.json`);
    if (!existsSync(posePath)) { missingPose++; continue; }
    const pose = JSON.parse(readFileSync(posePath, "utf8"));
    const frames: PoseFrame[] = pose.frames.map((f: any) => ({
      t: f.t,
      landmarks: f.landmarks?.map((p: number[]) => ({ x: p[0], y: p[1], z: p[2], visibility: p[3] })) ?? null,
      world: f.world?.map((p: number[]) => ({ x: p[0], y: p[1], z: p[2], visibility: p[3] })) ?? null,
    }));
    const view = (["face-on", "down-the-line"].includes(c.view) ? c.view : "unknown") as CameraView;
    let res;
    try { res = await fn({ frames, fps: c.capture_fps ?? pose.fps, view }); }
    catch (e) { res = { events: Object.fromEntries(EVENT_NAMES.map((k) => [k, null])) as any, metrics: {}, meta: { error: String(e) } }; }
    scores.push(scoreClip(c, frames.length, res, labels[String(c.id)]));
  }
  if (missingPose) console.warn(`WARNING: ${missingPose} clips have no cached poses (run: npm run poses)`);
  const agg = aggregate(scores);
  const sha = git("rev-parse --short HEAD"), branch = git("rev-parse --abbrev-ref HEAD"), dirty = git("status --porcelain -- . :!eval/SCOREBOARD.md") ? "+dirty" : "";
  const date = new Date().toLocaleString("sv-SE", { timeZone: "America/New_York" }).slice(0, 16) + " ET";

  const out = { set: SET, poseModel: MODEL, impl: source, sha: sha + dirty, branch, date, elapsedMs: Date.now() - t0, note: NOTE, aggregate: agg, clips: scores };
  mkdirSync(join(DATA, "results"), { recursive: true });
  const resPath = join(DATA, "results", `${new Date().toISOString().replace(/[:.]/g, "-")}_${sha}.json`);
  writeFileSync(resPath, JSON.stringify(out, null, 1));
  writeFileSync(join(DATA, "results", "latest.json"), JSON.stringify(out, null, 1));

  const pct = (x: number | null) => (x == null ? "n/a" : (100 * x).toFixed(1));
  const f1 = (x: number | null) => (x == null ? "n/a" : x.toFixed(2));
  console.log(`\nimpl: ${source}\nset: ${SET} (${agg.n} clips, pose model ${MODEL})`);
  console.log(`PCE overall: ${pct(agg.pce)}%   face-on: ${pct(agg.byView["face-on"]?.pce ?? null)}%   down-the-line: ${pct(agg.byView["down-the-line"]?.pce ?? null)}%   other: ${pct(agg.byView["other"]?.pce ?? null)}%`);
  console.log(`PCE real-time: ${pct(agg.bySpeed.realtime?.pce ?? null)}%   slow-mo: ${pct(agg.bySpeed.slow?.pce ?? null)}%`);
  console.log("event            PCE%   MAE(frames)  detected%");
  for (const k of EVENT_NAMES) { const e = agg.events[k]; console.log(`${k.padEnd(16)} ${pct(e.pce).padStart(5)}  ${f1(e.mae).padStart(10)}  ${pct(e.detected).padStart(8)}`); }
  console.log(`tempo ratio vs GolfDB-label tempo: MAE ${f1(agg.tempo.mae)}, median abs err ${f1(agg.tempo.medianAe)} (n=${agg.tempo.n})`);
  for (const [m, v] of Object.entries(agg.labeledMetrics)) console.log(`metric ${m}: MAE ${f1(v.mae)} (n=${v.n})`);
  console.log(`results: ${resPath}`);

  if (!flag("--no-scoreboard")) {
    const sb = resolve(here, "../SCOREBOARD.md");
    const lm = Object.entries(agg.labeledMetrics).map(([m, v]) => `${m} ${f1(v.mae)} (n=${v.n})`).join("; ") || "no labels yet";
    const row = `| ${date} | \`${sha}${dirty}\` | ${branch} | ${source.replace(/^.*\/(src\/analysis)/, "$1")} | ${SET} n=${agg.n} | **${pct(agg.pce)}** | ${pct(agg.byView["face-on"]?.pce ?? null)} | ${pct(agg.byView["down-the-line"]?.pce ?? null)} | ${f1(agg.mae)} | ${f1(agg.tempo.mae)} / ${f1(agg.tempo.medianAe)} | ${lm} | ${NOTE} |\n`;
    appendFileSync(sb, row);
    console.log(`appended row to ${sb}`);
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
