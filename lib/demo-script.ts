// Content for the autopilot demo walkthrough (components/demo/DemoDirector.tsx).
// Client-safe. Change BRAND / TAGLINE / DEMO_LINES here to retell the story.
//
// How to run it: open  http://localhost:3000/?demo=1  and start your screen
// recorder. Press Esc at any time to stop.

import type { LiveAnalysis } from "./ai/analysis-types";

export const BRAND = "Paper Trail";
export const TAGLINE = "Know what was decided, and why.";
export const SUBLINE = "Records your meetings, flags conflicts between teams, and traces every claim to its source.";

// sessionStorage flag: true only while the autopilot is running. The recorder
// reads it to skip the microphone and the live AI call, so the take is
// deterministic. It is cleared when the run ends or is aborted.
export const DEMO_FLAG = "mst.demo.running";

export function isDemoMode(): boolean {
  try {
    return sessionStorage.getItem(DEMO_FLAG) === "1";
  } catch {
    return false;
  }
}

export const DEMO_TITLE = "Identity checks pilot readiness";

// What "gets said" in the pretend meeting, one chat bubble per line.
export const DEMO_LINES: string[] = [
  "Priya (Eng): The identity check is built to the vendor spec. It tolerates up to 5 percent false positives.",
  "Amir (Risk): Policy v4 caps false positives at 2 percent. We can't pilot at 5.",
  "Priya (Eng): The spec says 5. That's the number we tested against.",
  "Amir (Risk): Then we're not ready. Let's confirm which number is current.",
  "Dana (Product): Agreed. The pilot waits until Eng retunes to 2 percent.",
];

// The canned "AI summary" shown when the pretend meeting is summarized.
export const DEMO_ANALYSIS: LiveAnalysis = {
  summaryPoints: [
    "Engineering built the identity check to the vendor spec, which tolerates up to 5% false positives.",
    "Risk Policy v4 caps false positives at 2%, so the build does not meet policy.",
    "The pilot is on hold until Engineering retunes the match model to 2%.",
  ],
  actionItems: [
    { text: "Retune the identity-check match model to the 2% threshold", owner: "Priya (Eng)" },
    { text: "Confirm which false-positive number is current and update the vendor spec", owner: "Amir (Risk)" },
  ],
  conflicts: [
    {
      title: "Risk requires a 2% false-positive threshold, but Eng built to 5%",
      type: "stale",
      impact: "The pilot would launch with a threshold that violates Risk Policy v4.",
      teamA: "Risk",
      teamB: "Engineering",
      explanation:
        "Engineering followed the vendor spec (5%). Risk Policy v4 tightened the threshold to 2%, and the spec was never updated.",
      quoteA: "Policy v4 caps false positives at 2 percent. We can't pilot at 5.",
      quoteB: "The spec says 5. That's the number we tested against.",
      significance: 0.96,
    },
  ],
  unsourcedClaims: [],
  confusions: [],
};
