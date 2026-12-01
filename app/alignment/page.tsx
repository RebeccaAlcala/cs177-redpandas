"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PageHero } from "@/components/ui/PageHero";
import { Card } from "@/components/ui/Card";
import { loadMeetings, type SavedMeeting } from "@/lib/local-meetings";
import {
  hoursToResolve,
  loadConflictStates,
  type ConflictStateMap,
} from "@/lib/conflict-state";
import { DISMISS_REASONS, isMisalignment } from "@/lib/conflict-meta";

// /alignment: does the product actually improve cross-functional alignment?
// Outcome metrics, not just "conflicts found". Everything here is computed in
// the browser from the person's recorded meetings and their conflict workflow
// (open / acknowledged / resolved / dismissed). Numbers from sample data are
// illustrative; real evidence comes from the user study in docs/evaluation-plan.md.

function median(xs: number[]): number | undefined {
  if (xs.length === 0) return undefined;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function formatHours(h: number | undefined): string {
  if (h === undefined) return "—";
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min`;
  if (h < 48) return `${Math.round(h * 10) / 10} h`;
  return `${Math.round(h / 24)} days`;
}

function avg(xs: number[]): number | undefined {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : undefined;
}

function Tile({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number;
  hint: string;
}) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="font-display text-4xl leading-none font-medium text-gray-900">{value}</div>
      <div className="mt-2 text-sm font-medium text-gray-900">{label}</div>
      <p className="mt-1 text-xs leading-relaxed text-gray-500">{hint}</p>
    </div>
  );
}

export default function AlignmentPage() {
  const [loaded, setLoaded] = useState(false);
  const [meetings, setMeetings] = useState<SavedMeeting[]>([]);
  const [stateMap, setStateMap] = useState<ConflictStateMap>({});

  useEffect(() => {
    setMeetings(loadMeetings());
    setStateMap(loadConflictStates());
    setLoaded(true);
  }, []);

  const states = Object.values(stateMap);
  const count = (s: string) => states.filter((x) => x.status === s).length;
  const resolvedHours = states
    .map((s) => hoursToResolve(s))
    .filter((h): h is number => h !== undefined);
  const flagged = states.length;
  const dismissed = count("dismissed");
  const acceptedPct = flagged > 0 ? Math.round(((flagged - dismissed) / flagged) * 100) : undefined;

  // Oldest first, so the table reads as a timeline.
  const timeline = [...meetings].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  const rows = timeline.map((m) => ({
    id: m.id,
    title: m.title,
    date: m.createdAt,
    clarifications: m.analysis.clarifications ?? 0,
    revisited: m.analysis.revisitedDecisions ?? [],
    unsourced: m.analysis.unsourcedClaims.length,
    conflicts: m.analysis.conflicts.filter((c) => isMisalignment(c.type)).length,
  }));
  const totalRevisited = rows.reduce((n, r) => n + r.revisited.length, 0);
  const revisitedRate = rows.length ? totalRevisited / rows.length : undefined;

  // Trend: average clarification exchanges in the earlier half vs the later half.
  let trend: string | undefined;
  if (rows.length >= 4) {
    const half = Math.floor(rows.length / 2);
    const early = avg(rows.slice(0, half).map((r) => r.clarifications)) ?? 0;
    const late = avg(rows.slice(rows.length - half).map((r) => r.clarifications)) ?? 0;
    trend = `Clarification exchanges per meeting: ${early.toFixed(1)} in your earlier meetings, ${late.toFixed(1)} in your latest.`;
  }

  const empty = loaded && rows.length === 0 && flagged === 0;

  return (
    <main className="mx-auto max-w-6xl px-6 py-8">
      <PageHero
        title="Alignment"
        subtitle="Are teams getting more aligned? These measure outcomes (how fast conflicts close, how often decisions get re-opened, how much time goes to clarifying), not just how many conflicts were found."
        stats={[
          { label: "Meetings tracked", value: rows.length },
          { label: "Conflicts resolved", value: count("resolved") },
        ]}
      />

      {!loaded ? (
        <div className="rounded-2xl bg-gray-100/70 px-6 py-12 text-center text-sm text-gray-400">
          Loading…
        </div>
      ) : empty ? (
        <div className="rounded-2xl bg-gray-100/70 px-6 py-12 text-center text-sm text-gray-500">
          Nothing to measure yet.{" "}
          <Link href="/record" className="font-medium text-accent hover:underline">
            Record a meeting
          </Link>{" "}
          or{" "}
          <Link href="/conflicts" className="font-medium text-accent hover:underline">
            open Conflicts
          </Link>{" "}
          (import the sample data there) and track a few conflicts to resolution.
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Tile
              label="Median time to resolve"
              value={formatHours(median(resolvedHours))}
              hint={`From first detected to marked resolved. ${resolvedHours.length} resolved so far; lower is better.`}
            />
            <Tile
              label="Open conflicts"
              value={count("open") + count("acknowledged")}
              hint={`${count("open")} open, ${count("acknowledged")} acknowledged but not yet resolved.`}
            />
            <Tile
              label="Decisions re-opened"
              value={totalRevisited}
              hint={
                revisitedRate === undefined
                  ? "How often a meeting re-debates something already decided."
                  : `${revisitedRate.toFixed(1)} per meeting. Lower means fewer settled issues are revisited.`
              }
            />
            <Tile
              label="Flags that held up"
              value={acceptedPct === undefined ? "—" : `${acceptedPct}%`}
              hint={`${dismissed} of ${flagged} flags were dismissed as not real conflicts. A live accuracy estimate.`}
            />
          </div>

          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <Card title="Why flags were dismissed">
              {dismissed === 0 ? (
                <p className="text-sm text-gray-500">
                  No flags dismissed yet. When you mark one as terminology, a tradeoff or not a
                  conflict on the Conflicts page, the reason shows up here.
                </p>
              ) : (
                <ul className="space-y-2 text-sm text-gray-800">
                  {DISMISS_REASONS.map((r) => {
                    const n = states.filter((s) => s.status === "dismissed" && s.reason === r.id).length;
                    return (
                      <li key={r.id} className="flex items-center justify-between gap-4">
                        <span>
                          {r.label}
                          <span className="block text-xs text-gray-500">{r.hint}</span>
                        </span>
                        <span className="font-medium">{n}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>

            <Card title="How each metric is measured">
              <ul className="space-y-2 text-xs leading-relaxed text-gray-600">
                <li>
                  <span className="font-semibold text-gray-900">Time to resolve:</span> hours from
                  when a conflict first appears to when someone marks it resolved.
                </li>
                <li>
                  <span className="font-semibold text-gray-900">Decisions re-opened:</span> the AI
                  compares each new meeting with earlier ones and lists settled decisions people
                  re-debate.
                </li>
                <li>
                  <span className="font-semibold text-gray-900">Clarification exchanges:</span> times
                  someone stopped to ask what a term, number or earlier decision meant.
                </li>
                <li>
                  <span className="font-semibold text-gray-900">Flags that held up:</span> flagged
                  conflicts that were not dismissed, a proxy for precision in real use.
                </li>
              </ul>
            </Card>
          </div>

          <div className="mt-6">
            <Card title="Meeting by meeting">
              {rows.length === 0 ? (
                <p className="text-sm text-gray-500">
                  Record meetings to see how clarification time, re-opened decisions and unsourced
                  claims change over time.
                </p>
              ) : (
                <>
                  {trend ? <p className="mb-3 text-sm text-gray-700">{trend}</p> : null}
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[32rem] text-left text-sm">
                      <thead className="text-xs text-gray-500">
                        <tr>
                          <th className="pr-4 pb-2 font-medium">Meeting</th>
                          <th className="px-2 pb-2 font-medium">Clarifications</th>
                          <th className="px-2 pb-2 font-medium">Re-opened</th>
                          <th className="px-2 pb-2 font-medium">Unsourced</th>
                          <th className="pl-2 pb-2 font-medium">Conflicts</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 text-gray-800">
                        {rows.map((r) => (
                          <tr key={r.id} className="align-top">
                            <td className="py-2 pr-4">
                              <span className="font-medium text-gray-900">{r.title}</span>
                              <span className="block text-xs text-gray-500">
                                {new Date(r.date).toLocaleDateString()}
                              </span>
                              {r.revisited.map((v, i) => (
                                <span key={i} className="mt-1 block text-xs text-orange-800">
                                  ↻ {v.decision}
                                  {v.priorMeeting ? ` (decided in ${v.priorMeeting})` : ""}
                                </span>
                              ))}
                            </td>
                            <td className="px-2 py-2">{r.clarifications}</td>
                            <td className="px-2 py-2">{r.revisited.length}</td>
                            <td className="px-2 py-2">{r.unsourced}</td>
                            <td className="py-2 pl-2">{r.conflicts}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </Card>
          </div>

          <p className="mt-6 text-xs leading-relaxed text-gray-500">
            These numbers come from the meetings you recorded and the conflicts you tracked in this
            browser. Sample data only illustrates the metrics. To test whether the product really
            improves alignment, run the task-based study in <code>docs/evaluation-plan.md</code>.
          </p>
        </>
      )}
    </main>
  );
}
