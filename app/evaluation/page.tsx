import fs from "fs";
import path from "path";
import Link from "next/link";
import { PageHero } from "@/components/ui/PageHero";
import { Card } from "@/components/ui/Card";
import { CONFLICT_TYPES, CONFLICT_TYPE_META } from "@/lib/conflict-meta";
import {
  THRESHOLDS,
  byLabelType,
  isFlagged,
  isPositiveCase,
  metricsAt,
  pct,
  topPrediction,
  type EvalResults,
} from "@/lib/eval-metrics";

// /evaluation: what counts as a meaningful conflict, and how accurately the
// detector tells real misalignment from terminology differences and tradeoffs.
// Scores come from data/eval/results.json, written by `npm run eval`. No numbers
// are shown until that has been run, so nothing here is made up.

function readResults(): EvalResults | undefined {
  try {
    const raw = fs.readFileSync(path.join(process.cwd(), "data", "eval", "results.json"), "utf8");
    const parsed = JSON.parse(raw) as EvalResults;
    return Array.isArray(parsed.cases) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

export default function EvaluationPage() {
  const results = readResults();
  const scored = results?.cases.filter((c) => !c.error) ?? [];
  const positives = scored.filter(isPositiveCase).length;
  const BALANCED = 0.7;

  return (
    <main className="mx-auto max-w-6xl px-6 py-8">
      <PageHero
        title="Evaluation"
        subtitle="What counts as a meaningful conflict, how the product tells real misalignment from terminology and perspective, and how accurate that is on a labeled test set."
        stats={
          results
            ? [
                { label: "Test cases", value: scored.length },
                { label: "Real conflicts", value: positives },
              ]
            : []
        }
      />

      <Card title="What counts as a meaningful conflict">
        <p className="text-sm leading-relaxed text-gray-700">
          A flag is a real conflict only if all four hold: (1) both sides are about the same thing,
          (2) both cannot be true, or they imply incompatible actions, (3) it affects a decision,
          number, deadline or owner, and (4) nobody has already acknowledged and settled it.
          Anything that fails (2) or (3) is labeled instead of counted.
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[32rem] text-left text-sm">
            <thead className="text-xs text-gray-500">
              <tr>
                <th className="pr-4 pb-2 font-medium">Type</th>
                <th className="pr-4 pb-2 font-medium">Meaning</th>
                <th className="pb-2 font-medium">Counted as a conflict?</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-gray-800">
              {CONFLICT_TYPES.map((t) => (
                <tr key={t} className="align-top">
                  <td className="py-2 pr-4 font-medium text-gray-900">{CONFLICT_TYPE_META[t].label}</td>
                  <td className="py-2 pr-4">{CONFLICT_TYPE_META[t].description}</td>
                  <td className="py-2">
                    {CONFLICT_TYPE_META[t].misalignment ? "Yes, needs resolution" : "No, labeled only"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="mt-6">
        <Card title="How accuracy is measured">
          <p className="text-sm leading-relaxed text-gray-700">
            The test set has 14 short meeting transcripts we wrote and labeled by hand: 8 contain a
            real conflict (factual, definitional or stale) and 6 are decoys that look like
            disagreement but are not (terminology differences, tradeoffs, or full agreement). The
            detector runs on each one. A case counts as flagged when it reports a real-conflict type
            at or above the sensitivity threshold. Precision asks how many flags were real; recall
            asks how many real conflicts were caught.
          </p>
        </Card>
      </div>

      {!results ? (
        <div className="mt-6 rounded-2xl bg-gray-100/70 px-6 py-10 text-center text-sm text-gray-600">
          No results yet. Run <code className="rounded bg-white px-1.5 py-0.5">npm run eval</code>{" "}
          locally (it needs your Anthropic key in <code>.env.local</code>), then commit{" "}
          <code>data/eval/results.json</code>.
        </div>
      ) : (
        <>
          <div className="mt-6">
            <Card title="Precision and recall at each sensitivity level">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[32rem] text-left text-sm">
                  <thead className="text-xs text-gray-500">
                    <tr>
                      <th className="pr-4 pb-2 font-medium">Sensitivity</th>
                      <th className="px-2 pb-2 font-medium">Precision</th>
                      <th className="px-2 pb-2 font-medium">Recall</th>
                      <th className="px-2 pb-2 font-medium">F1</th>
                      <th className="px-2 pb-2 font-medium">Type correct</th>
                      <th className="pl-2 pb-2 font-medium">TP / FP / FN / TN</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 text-gray-800">
                    {THRESHOLDS.map((t) => {
                      const m = metricsAt(results, t.min);
                      return (
                        <tr key={t.label}>
                          <td className="py-2 pr-4 font-medium text-gray-900">{t.label}</td>
                          <td className="px-2 py-2">{pct(m.precision)}</td>
                          <td className="px-2 py-2">{pct(m.recall)}</td>
                          <td className="px-2 py-2">{pct(m.f1)}</td>
                          <td className="px-2 py-2">{pct(m.typeAccuracy)}</td>
                          <td className="py-2 pl-2">
                            {m.tp} / {m.fp} / {m.fn} / {m.tn}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-xs text-gray-500">
                Run with {results.model} on {new Date(results.generatedAt).toLocaleDateString()}.
                &ldquo;Type correct&rdquo; is how often the strongest flag on a real conflict had the
                right type.
              </p>
            </Card>
          </div>

          <div className="mt-6">
            <Card title="Does it tell real conflicts from decoys? (Balanced)">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[28rem] text-left text-sm">
                  <thead className="text-xs text-gray-500">
                    <tr>
                      <th className="pr-4 pb-2 font-medium">Case label</th>
                      <th className="px-2 pb-2 font-medium">Cases</th>
                      <th className="px-2 pb-2 font-medium">Flagged as conflict</th>
                      <th className="pl-2 pb-2 font-medium">Should be</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 text-gray-800">
                    {byLabelType(results, BALANCED)
                      .filter((r) => r.cases > 0)
                      .map((r) => (
                        <tr key={r.type}>
                          <td className="py-2 pr-4 font-medium text-gray-900">
                            {CONFLICT_TYPE_META[r.type].label}
                          </td>
                          <td className="px-2 py-2">{r.cases}</td>
                          <td className="px-2 py-2">
                            {r.flagged} ({pct(r.rate)})
                          </td>
                          <td className="py-2 pl-2 text-gray-600">
                            {CONFLICT_TYPE_META[r.type].misalignment
                              ? "Flagged (higher is better)"
                              : "Not flagged (lower is better)"}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>

          <div className="mt-6">
            <Card title="Every case (Balanced)">
              <ul className="divide-y divide-gray-100 text-sm">
                {results.cases.map((c) => {
                  const positive = isPositiveCase(c);
                  const flagged = isFlagged(c, BALANCED);
                  const correct = !c.error && positive === flagged;
                  const top = topPrediction(c, BALANCED);
                  return (
                    <li key={c.id} className="flex flex-wrap items-start justify-between gap-3 py-2.5">
                      <div className="min-w-0 flex-1 basis-64">
                        <span className="font-medium text-gray-900">{c.title}</span>
                        <span className="block text-xs text-gray-500">
                          Label:{" "}
                          {c.labelTypes.length
                            ? c.labelTypes.map((t) => CONFLICT_TYPE_META[t].label).join(", ")
                            : "No conflict"}
                          {" · "}
                          {c.error
                            ? "run failed"
                            : top
                              ? `Flagged: ${top.title} (${CONFLICT_TYPE_META[top.type ?? "factual"].label}, ${Math.round(top.significance * 100)}%)`
                              : "Nothing flagged as a conflict"}
                        </span>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          c.error
                            ? "bg-gray-100 text-gray-600"
                            : correct
                              ? "bg-green-50 text-green-800"
                              : "bg-red-50 text-red-800"
                        }`}
                      >
                        {c.error ? "Error" : correct ? "Correct" : positive ? "Missed" : "False alarm"}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </Card>
          </div>
        </>
      )}

      <div className="mt-6">
        <Card title="Limits of this evaluation">
          <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-gray-700">
            <li>The test set is small (14 cases) and the transcripts are short and written by us.</li>
            <li>
              One person labeled them. Having a second person label independently and reporting
              their agreement would strengthen the labels.
            </li>
            <li>
              In real use, the share of flags readers keep versus dismiss is a live accuracy
              estimate; see{" "}
              <Link href="/alignment" className="font-medium text-accent hover:underline">
                Alignment
              </Link>
              .
            </li>
          </ul>
        </Card>
      </div>
    </main>
  );
}
