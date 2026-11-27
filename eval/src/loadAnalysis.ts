import { existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { AnalysisInput, AnalysisResult } from "./contract.js";

const here = dirname(fileURLToPath(import.meta.url));
export type AnalyzeFn = (i: AnalysisInput) => AnalysisResult | Promise<AnalysisResult>;

/** Resolve the analysis implementation: $ANALYSIS_MODULE, else the app's src/analysis, else the stub. */
export async function loadAnalysis(): Promise<{ fn: AnalyzeFn; source: string }> {
  const candidates = [
    process.env.ANALYSIS_MODULE,
    resolve(here, "../../src/analysis/index.ts"),
    resolve(here, "../../src/analysis/index.js"),
  ].filter(Boolean) as string[];
  if (process.env.ANALYSIS_USE_STUB !== "1") {
    for (const c of candidates) {
      const p = resolve(c);
      if (!existsSync(p)) continue;
      const mod: any = await import(pathToFileURL(p).href);
      const fn = mod.analyzeSwing ?? mod.analyze ?? mod.default?.analyzeSwing ?? mod.default;
      if (typeof fn === "function") return { fn, source: p };
      throw new Error(`${p} has no analyzeSwing() export; see eval/src/contract.ts`);
    }
  }
  const stub = await import("./stub/analysis.js");
  return { fn: stub.analyzeSwing, source: `eval/src/stub (${process.env.ANALYSIS_STUB ?? "wrist"})` };
}
