// Per-conflict workflow state, stored only in the browser (localStorage), like
// recorded meetings. Every read and write is guarded so a blocked or full store
// never crashes a page. Client-side only.

import type { DismissReason } from "./conflict-meta";

export type ConflictStatus = "open" | "acknowledged" | "resolved" | "dismissed";

export interface ConflictState {
  status: ConflictStatus;
  detectedAt: string; // ISO: when the conflict first appeared to this user
  updatedAt: string; // ISO
  acknowledgedAt?: string;
  resolvedAt?: string;
  dismissedAt?: string;
  reason?: DismissReason; // set when status === "dismissed"
  note?: string; // resolution note
}

export type ConflictStateMap = Record<string, ConflictState>;

const KEY = "mst.conflict-state.v1";

export function loadConflictStates(): ConflictStateMap {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : {};
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as ConflictStateMap)
      : {};
  } catch {
    return {};
  }
}

export function saveConflictStates(states: ConflictStateMap): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(states));
  } catch {
    /* ignore (private mode, quota) */
  }
}

// Move a conflict to a new status, stamping the right timestamp. Pure: returns a
// new map, so callers can feed it to React state and then save it.
export function withStatus(
  states: ConflictStateMap,
  id: string,
  status: ConflictStatus,
  detectedAt: string,
  extra: { reason?: DismissReason; note?: string } = {},
): ConflictStateMap {
  const now = new Date().toISOString();
  const prev = states[id];
  const next: ConflictState = {
    ...prev,
    detectedAt: prev?.detectedAt ?? detectedAt,
    status,
    updatedAt: now,
  };
  if (status === "acknowledged") {
    next.acknowledgedAt = now;
    delete next.resolvedAt; // moved back from resolved
    delete next.note;
  }
  if (status === "resolved") {
    next.resolvedAt = now;
    if (extra.note !== undefined) next.note = extra.note.trim() || undefined;
  }
  if (status === "dismissed") {
    next.dismissedAt = now;
    next.reason = extra.reason ?? "not_a_conflict";
  }
  if (status === "open") {
    // Reopening clears the end-of-life fields.
    delete next.resolvedAt;
    delete next.dismissedAt;
    delete next.reason;
  }
  return { ...states, [id]: next };
}

// Hours between detection and resolution, or undefined if not resolved.
export function hoursToResolve(s: ConflictState | undefined): number | undefined {
  if (!s?.resolvedAt) return undefined;
  const ms = Date.parse(s.resolvedAt) - Date.parse(s.detectedAt);
  return Number.isFinite(ms) && ms >= 0 ? ms / 3_600_000 : undefined;
}
