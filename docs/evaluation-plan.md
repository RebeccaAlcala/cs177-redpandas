# Evaluation plan: conflicts and alignment

This answers two pieces of feedback on the milestone: (1) define what counts as a meaningful conflict and how we evaluate detection accuracy, and (2) measure whether the product actually improves cross-functional alignment, beyond counting conflicts.

## 1. What counts as a meaningful conflict

A flag is a **real conflict (misalignment)** only if all four are true:

1. Both sides are about the same thing.
2. Both cannot be true, or they imply incompatible actions.
3. It affects a decision, number, deadline, or owner.
4. Nobody has already acknowledged and settled it.

Everything the detector reports is given one type (`lib/conflict-meta.ts`):

| Type | Meaning | Counted as a conflict? |
|---|---|---|
| Factual | Different numbers, facts, or policies for the same thing | Yes |
| Definitional | Same term, different meaning, and the difference changes a decision or an estimate | Yes |
| Stale or overturned | A claim contradicts a newer doc, policy, or overturned decision still in use | Yes |
| Tradeoff | Different priorities, no contradiction; a tension to decide | No, labeled only |
| Terminology only | Different words for compatible positions | No, labeled only |

Readers can dismiss a flag as "just terminology", "a tradeoff", or "not a conflict". Those reasons are saved and feed the alignment metrics.

## 2. How detection accuracy is evaluated

- **Test set:** `data/eval/cases.json`, 14 short transcripts. 8 contain a real conflict (3 types) and 6 are decoys: terminology differences, tradeoffs where both sides agree on the plan, and one case where everyone agrees. Two cases supply an earlier meeting as context to test stale or overturned decisions.
- **Run:** `npm run eval` (needs `ANTHROPIC_API_KEY` in `.env.local`). It writes `data/eval/results.json`. Commit that file so the `/evaluation` page shows the numbers.
- **Scoring (per case):** positive if the label is factual, definitional or stale; negative otherwise. Flagged if the detector reports a real-conflict type at or above the sensitivity threshold.
  - Precision = flagged real conflicts / all flagged cases.
  - Recall = flagged real conflicts / all real conflicts.
  - Type accuracy = how often the strongest flag on a real conflict has the right type.
  - Decoy false-alarm rate per decoy type.
  - Reported at three sensitivity levels (0.85, 0.7, 0).
- **Strengthening the labels:** have a second teammate label the 14 cases independently (without seeing the labels), then report percent agreement and Cohen's kappa. Resolve differences and update `cases.json`.
- **Live signal:** the share of flags readers keep versus dismiss (shown on `/alignment` as "Flags that held up").
- **Limits to state in the write-up:** small, synthetic, short transcripts; one labeler unless the step above is done.

## 3. Measuring whether alignment improves

Outcome metrics (`/alignment`), all computed from recorded meetings and the conflict workflow:

| Metric | How it is measured | Good direction |
|---|---|---|
| Time to resolve | Hours from first detected to marked resolved | Down |
| Decisions re-opened | Per meeting, decisions from earlier meetings that people re-debate (AI compares with prior meetings) | Down |
| Clarification exchanges | Per meeting, times someone stopped to ask what a term, number, or earlier decision meant | Down |
| Unsourced claims | Per meeting | Down |
| Flags that held up | Flags not dismissed / all flags | Up |

Numbers from sample data only illustrate these metrics. Real evidence needs the study below.

## 4. User study (5 to 6 participants, about 20 minutes each)

**Question:** does the tool help someone get to the right answer faster than a plain pile of transcripts?

**Setup:** two matched sets of 3 realistic questions (e.g. "What did we decide about export scope, and why?", "Is anything blocking the identity-check pilot?", "Who disagrees about ID image retention?"). Each participant answers set A with plain transcripts (folder of text files) and set B with the tool, in alternating order across participants to avoid order effects.

**Measures:**
- Time to a correct answer for each question.
- Correctness against an answer key (correct / partly / wrong).
- Confidence: "I know what was decided and why", 1 to 5, after each condition.
- Short free-text: what was confusing, what they would trust.

**Report:** median time and percent correct per condition, the confidence difference, and two or three quotes. State the sample size honestly; with 5 or 6 people this is directional, not statistically conclusive.

## 5. Suggested wording for the final draft

- Define "meaningful conflict" with the four tests and the type table above.
- Report precision, recall and decoy false-alarm rate from `/evaluation`, with the limits.
- Report the alignment metrics as the measures the product is designed to move, and the study as the evidence that it moves them.
