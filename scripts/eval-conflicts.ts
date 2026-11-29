// Runs the conflict detector on the labeled test cases in data/eval/cases.json and
// writes the raw predictions to data/eval/results.json. The /evaluation page and
// the summary printed here both score from that file (lib/eval-metrics.ts).
//
//   npm run eval                run every case (needs ANTHROPIC_API_KEY in .env.local or .env)
//   npm run eval -- e01 d03     run only these case ids
//
// Each case is one API call, so a full run is about 14 calls.

import fs from "fs";
import path from "path";
import { analyzeTranscript } from "../lib/ai/analyze";
import type { PriorMeetingContext } from "../lib/ai/analysis-types";
import { isConflictType, type ConflictType } from "../lib/conflict-meta";
import {
  THRESHOLDS,
  byLabelType,
  metricsAt,
  pct,
  type EvalCaseResult,
  type EvalResults,
} from "../lib/eval-metrics";

interface EvalCase {
  id: string;
  title: string;
  labelTypes: string[];
  note?: string;
  transcript: string;
  prior?: PriorMeetingContext[];
}

const ROOT = process.cwd();
const CASES_FILE = path.join(ROOT, "data", "eval", "cases.json");
const RESULTS_FILE = path.join(ROOT, "data", "eval", "results.json");

// Tiny env loader so nobody needs dotenv. Real env vars win.
function loadEnvFile(name: string): void {
  try {
    const raw = fs.readFileSync(path.join(ROOT, name), "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (!m || line.trim().startsWith("#")) continue;
      if (process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
    }
  } catch {
    /* file missing is fine */
  }
}

async function main(): Promise<void> {
  loadEnvFile(".env.local");
  loadEnvFile(".env");
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    console.error("Missing ANTHROPIC_API_KEY. Put it in .env.local and run again.");
    process.exit(1);
  }

  const wanted = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  const all = JSON.parse(fs.readFileSync(CASES_FILE, "utf8")) as EvalCase[];
  const cases = wanted.length ? all.filter((c) => wanted.includes(c.id)) : all;
  if (cases.length === 0) {
    console.error("No matching cases.");
    process.exit(1);
  }

  // Keep earlier results for cases we are not re-running.
  let existing: EvalCaseResult[] = [];
  if (wanted.length) {
    try {
      existing = (JSON.parse(fs.readFileSync(RESULTS_FILE, "utf8")) as EvalResults).cases;
    } catch {
      existing = [];
    }
  }

  const fresh: EvalCaseResult[] = [];
  for (const c of cases) {
    const labelTypes = c.labelTypes.filter((t): t is ConflictType => isConflictType(t));
    try {
      const analysis = await analyzeTranscript(c.transcript, c.title, apiKey, c.prior ?? []);
      fresh.push({
        id: c.id,
        title: c.title,
        labelTypes,
        note: c.note,
        predictions: analysis.conflicts.map((x) => ({
          title: x.title,
          type: x.type,
          significance: x.significance ?? 0.7,
        })),
      });
      console.log(`✓ ${c.id} ${c.title}: ${analysis.conflicts.length} conflict(s) reported`);
    } catch (err) {
      fresh.push({
        id: c.id,
        title: c.title,
        labelTypes,
        note: c.note,
        error: (err as Error).message.slice(0, 300),
        predictions: [],
      });
      console.log(`✗ ${c.id} ${c.title}: ${(err as Error).message.slice(0, 120)}`);
    }
  }

  const ids = new Set(fresh.map((f) => f.id));
  const merged = [...existing.filter((e) => !ids.has(e.id)), ...fresh].sort((a, b) =>
    a.id.localeCompare(b.id),
  );
  const results: EvalResults = {
    generatedAt: new Date().toISOString(),
    model: process.env.ANTHROPIC_MODEL ?? "claude-sonnet-5-5",
    cases: merged,
  };
  fs.writeFileSync(RESULTS_FILE, JSON.stringify(results, null, 2) + "\n");

  console.log("\nSummary (per sensitivity level):");
  for (const t of THRESHOLDS) {
    const m = metricsAt(results, t.min);
    console.log(
      `  ${t.label.padEnd(17)} precision ${pct(m.precision)}  recall ${pct(m.recall)}  F1 ${pct(m.f1)}  type accuracy ${pct(m.typeAccuracy)}  (TP ${m.tp} FP ${m.fp} FN ${m.fn} TN ${m.tn})`,
    );
  }
  console.log("\nBy label type at Balanced:");
  for (const r of byLabelType(results, 0.7)) {
    if (r.cases > 0) console.log(`  ${r.type.padEnd(13)} ${r.flagged}/${r.cases} flagged`);
  }
  console.log(`\nWrote ${path.relative(ROOT, RESULTS_FILE)}. Commit it so the Evaluation page shows the numbers.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
