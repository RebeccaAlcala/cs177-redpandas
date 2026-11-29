// Pure scoring for the conflict-detection evaluation. Shared by
// scripts/eval-conflicts.ts (which prints a summary) and the /evaluation page.
// No server-only imports.
//
// Scoring is per test case. A case is a POSITIVE if its ground-truth label is a
// real misalignment (factual, definitional, stale). It is a NEGATIVE if the label
// is a decoy (tradeoff, terminology) or the case has no label at all. A case is
// "flagged" when the detector reports at least one misalignment-type conflict at
// or above the sensitivity threshold.

import { CONFLICT_TYPES, isMisalignment, type ConflictType } from "./conflict-meta";

export interface EvalPrediction {
  title: string;
  type?: ConflictType;
  significance: number;
}

export interface EvalCaseResult {
  id: string;
  title: string;
  labelTypes: ConflictType[]; // ground truth; empty = nothing to flag
  note?: string;
  error?: string; // set when the analyzer call failed; the case is skipped in scoring
  predictions: EvalPrediction[];
}

export interface EvalResults {
  generatedAt: string;
  model: string;
  cases: EvalCaseResult[];
}

// The sensitivity levels used by the Conflicts page.
export const THRESHOLDS = [
  { label: "Only significant", min: 0.85 },
  { label: "Balanced", min: 0.7 },
  { label: "Catch everything", min: 0 },
] as const;

export function isPositiveCase(c: EvalCaseResult): boolean {
  return c.labelTypes.some((t) => isMisalignment(t));
}

export function isFlagged(c: EvalCaseResult, threshold: number): boolean {
  return c.predictions.some((p) => isMisalignment(p.type) && p.significance >= threshold);
}

// The strongest misalignment prediction in a case, if any.
export function topPrediction(c: EvalCaseResult, threshold: number): EvalPrediction | undefined {
  return c.predictions
    .filter((p) => isMisalignment(p.type) && p.significance >= threshold)
    .sort((a, b) => b.significance - a.significance)[0];
}

export interface Metrics {
  threshold: number;
  tp: number;
  fp: number;
  fn: number;
  tn: number;
  precision?: number;
  recall?: number;
  f1?: number;
  // Of the true positives, how often the top prediction had the right type.
  typeAccuracy?: number;
}

function ratio(n: number, d: number): number | undefined {
  return d > 0 ? n / d : undefined;
}

export function metricsAt(results: EvalResults, threshold: number): Metrics {
  const scored = results.cases.filter((c) => !c.error);
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;
  let typeHits = 0;
  for (const c of scored) {
    const positive = isPositiveCase(c);
    const flagged = isFlagged(c, threshold);
    if (positive && flagged) {
      tp++;
      const top = topPrediction(c, threshold);
      if (top?.type && c.labelTypes.includes(top.type)) typeHits++;
    } else if (positive) fn++;
    else if (flagged) fp++;
    else tn++;
  }
  const precision = ratio(tp, tp + fp);
  const recall = ratio(tp, tp + fn);
  const f1 =
    precision !== undefined && recall !== undefined && precision + recall > 0
      ? (2 * precision * recall) / (precision + recall)
      : undefined;
  return { threshold, tp, fp, fn, tn, precision, recall, f1, typeAccuracy: ratio(typeHits, tp) };
}

export interface TypeRow {
  type: ConflictType;
  cases: number;
  flagged: number;
  // For real misalignment types: flagged / cases is the recall.
  // For decoy types: flagged / cases is the false-positive rate.
  rate?: number;
}

export function byLabelType(results: EvalResults, threshold: number): TypeRow[] {
  const scored = results.cases.filter((c) => !c.error);
  return CONFLICT_TYPES.map((type) => {
    const group = scored.filter((c) => c.labelTypes.includes(type));
    const flagged = group.filter((c) => isFlagged(c, threshold)).length;
    return { type, cases: group.length, flagged, rate: ratio(flagged, group.length) };
  });
}

export function pct(v: number | undefined): string {
  return v === undefined ? "n/a" : `${Math.round(v * 100)}%`;
}
