// Shared definition of what counts as a conflict. Client-safe (no server imports).
//
// A conflict is MEANINGFUL (a true misalignment) only if all of these hold:
//   1. Two claims are about the same thing.
//   2. Both cannot be true, or they imply incompatible actions.
//   3. It affects a decision, number, deadline, or owner.
//   4. Nobody has already acknowledged and settled it.
// Anything that fails (2) or (3) is a terminology difference or a tradeoff, and
// is labeled as such instead of being counted as a conflict.

export type ConflictType =
  | "factual" // different numbers, facts, or policies for the same thing
  | "definitional" // same term, different meaning, and the difference changes a decision or estimate
  | "stale" // a claim contradicts a newer doc, policy, or an overturned decision
  | "tradeoff" // different priorities; a tension to decide, not a contradiction
  | "terminology"; // different words for compatible positions; needs a glossary entry

export const CONFLICT_TYPES: ConflictType[] = [
  "factual",
  "definitional",
  "stale",
  "tradeoff",
  "terminology",
];

export interface ConflictTypeMeta {
  label: string;
  // One-line definition shown as a tooltip and on the evaluation page.
  description: string;
  // True for real misalignment. Tradeoffs and terminology are not counted as conflicts.
  misalignment: boolean;
  chip: string; // tailwind classes for the type chip
}

export const CONFLICT_TYPE_META: Record<ConflictType, ConflictTypeMeta> = {
  factual: {
    label: "Factual",
    description: "Teams state different numbers, facts, or policies for the same thing.",
    misalignment: true,
    chip: "bg-red-50 text-red-800 ring-red-200",
  },
  definitional: {
    label: "Definitional",
    description:
      "Teams use the same term to mean different things, and the difference changes a decision or an estimate.",
    misalignment: true,
    chip: "bg-orange-50 text-orange-800 ring-orange-200",
  },
  stale: {
    label: "Stale or overturned",
    description:
      "A claim contradicts a newer document, policy, or an overturned decision that people are still using.",
    misalignment: true,
    chip: "bg-amber-50 text-amber-800 ring-amber-200",
  },
  tradeoff: {
    label: "Tradeoff",
    description:
      "Teams prioritize different things. This is a tension that needs a decision, not a contradiction.",
    misalignment: false,
    chip: "bg-blue-50 text-blue-800 ring-blue-200",
  },
  terminology: {
    label: "Terminology only",
    description:
      "Teams use different words for compatible positions. Add a glossary entry; nothing to resolve.",
    misalignment: false,
    chip: "bg-gray-100 text-gray-700 ring-gray-200",
  },
};

export function isConflictType(v: unknown): v is ConflictType {
  return typeof v === "string" && (CONFLICT_TYPES as string[]).includes(v);
}

// Older recordings and seed rows may have no type. Treat those as real
// misalignment so nothing disappears, but never invent a type for display.
export function isMisalignment(type: ConflictType | undefined): boolean {
  return type ? CONFLICT_TYPE_META[type].misalignment : true;
}

// Why a reader marked a flagged conflict as "not a conflict". These reasons
// double as accuracy feedback (see /evaluation and /alignment).
export type DismissReason = "terminology" | "tradeoff" | "not_a_conflict";

export const DISMISS_REASONS: { id: DismissReason; label: string; hint: string }[] = [
  { id: "terminology", label: "Just terminology", hint: "Same meaning, different words" },
  { id: "tradeoff", label: "A tradeoff, not a conflict", hint: "Different priorities, nothing contradicts" },
  { id: "not_a_conflict", label: "Not a conflict", hint: "They don't actually disagree" },
];

export function dismissReasonLabel(r: DismissReason | undefined): string {
  return DISMISS_REASONS.find((d) => d.id === r)?.label ?? "Not a conflict";
}
