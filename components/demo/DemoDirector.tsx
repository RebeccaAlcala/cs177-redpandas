"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BRAND,
  DEMO_FLAG,
  DEMO_LINES,
  DEMO_TITLE,
  SUBLINE,
  TAGLINE,
} from "@/lib/demo-script";

// Autopilot for the promo video. Open  /?demo=1  and it signs in, "records" a
// meeting, summarizes it, opens the conflict and its source, resolves it, and
// tours decisions and alignment, with a moving cursor, a big step caption and a
// spotlight on whatever is being talked about, in about 80 seconds. Screen-record
// it once and you have the video. Esc stops it.
//
// It drives the real UI (clicks real buttons, types into real inputs). It is
// inert unless the URL has ?demo=1, so it never affects normal use.

const TOTAL_STEPS = 6;

type CardKind = "title" | "end" | null;
interface CursorState {
  x: number;
  y: number;
  pulse: number;
}
interface CaptionState {
  step: number;
  title: string;
  sub?: string;
  alert?: boolean;
}
interface Spot {
  x: number;
  y: number;
  w: number;
  h: number;
}

class Aborted extends Error {}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function setNativeValue(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

function qs<T extends Element = HTMLElement>(sel: string, root: ParentNode = document): T | null {
  return root.querySelector<T>(sel);
}

function findByText(selector: string, text: string, root: ParentNode = document): HTMLElement | null {
  const all = Array.from(root.querySelectorAll<HTMLElement>(selector));
  return all.find((el) => (el.textContent ?? "").includes(text)) ?? null;
}

// The smallest element whose text contains `text` (so we never pick a big wrapper).
function deepestWithText(text: string, root: ParentNode = document): HTMLElement | null {
  const hits = Array.from(root.querySelectorAll<HTMLElement>("body *")).filter((el) =>
    (el.textContent ?? "").includes(text),
  );
  return hits.find((el) => !Array.from(el.children).some((c) => (c.textContent ?? "").includes(text))) ?? null;
}

// Source panels stay mounted (inert) after closing, so pick the one that is open.
function openSourcePanel(): HTMLElement | null {
  return (
    Array.from(document.querySelectorAll<HTMLElement>('[aria-label="Source details"]')).find(
      (el) => !el.closest("[inert]"),
    ) ?? null
  );
}
function openPanelClose(): HTMLElement | null {
  return (
    Array.from(document.querySelectorAll<HTMLElement>('[aria-label="Close source panel"]')).find(
      (el) => !el.closest("[inert]"),
    ) ?? null
  );
}

function headerLink(href: string): HTMLElement | null {
  return qs<HTMLAnchorElement>(`header a[href="${href}"]`);
}

export function DemoDirector() {
  const router = useRouter();
  const [caption, setCaption] = useState<CaptionState | null>(null);
  const [card, setCard] = useState<CardKind>(null);
  const [running, setRunning] = useState(false);
  const [cursor, setCursor] = useState<CursorState | null>(null);
  const [spot, setSpot] = useState<Spot | null>(null);
  const abortRef = useRef(false);
  const startedRef = useRef(false);
  const pulseRef = useRef(0);

  useEffect(() => {
    const wantsDemo = new URLSearchParams(window.location.search).get("demo") === "1";
    if (!wantsDemo) {
      // A stale flag (tab reloaded mid-run) must never leave the recorder in demo mode.
      try {
        sessionStorage.removeItem(DEMO_FLAG);
      } catch {
        /* ignore */
      }
      return;
    }
    if (startedRef.current) return;
    startedRef.current = true;

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") abortRef.current = true;
    };
    window.addEventListener("keydown", onKey);

    const check = () => {
      if (abortRef.current) throw new Aborted();
    };
    const wait = async (ms: number) => {
      const end = Date.now() + ms;
      while (Date.now() < end) {
        check();
        await sleep(Math.min(100, end - Date.now()));
      }
    };
    async function waitFor<T>(fn: () => T | null | undefined | false, timeout = 10000): Promise<T> {
      const t0 = Date.now();
      while (Date.now() - t0 < timeout) {
        check();
        const v = fn();
        if (v) return v as T;
        await sleep(100);
      }
      throw new Error("demo: timed out waiting for an element");
    }

    const say = (step: number, title: string, sub?: string, alert = false) =>
      setCaption({ step, title, sub, alert });

    async function moveTo(el: Element) {
      el.scrollIntoView({ block: "center", behavior: "smooth" });
      await wait(400);
      const r = el.getBoundingClientRect();
      setCursor((c) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2, pulse: c?.pulse ?? 0 }));
      await wait(520);
    }
    async function click(el: HTMLElement) {
      await moveTo(el);
      pulseRef.current += 1;
      setCursor((c) => (c ? { ...c, pulse: pulseRef.current } : c));
      await wait(160);
      el.click();
      await wait(280);
    }
    async function typeInto(el: HTMLInputElement | HTMLTextAreaElement, text: string, perChar = 40) {
      await moveTo(el);
      el.focus();
      let cur = "";
      for (const ch of text) {
        cur += ch;
        setNativeValue(el, cur);
        await wait(perChar);
      }
      await wait(220);
    }
    // Dim everything except `el` and ring it, so the eye goes where the caption points.
    async function spotlight(el: HTMLElement, pad = 14) {
      el.scrollIntoView({ block: "center", behavior: "smooth" });
      await wait(650);
      const r = el.getBoundingClientRect();
      setSpot({ x: r.left - pad, y: r.top - pad, w: r.width + pad * 2, h: r.height + pad * 2 });
      await wait(450);
    }
    const clearSpot = () => setSpot(null);
    async function showCard(kind: Exclude<CardKind, null>, ms: number) {
      setCard(kind);
      await wait(ms);
    }

    async function run() {
      const t0 = Date.now();
      setRunning(true);
      document.body.style.paddingBottom = "170px"; // keep content clear of the caption
      try {
        sessionStorage.setItem(DEMO_FLAG, "1");
      } catch {
        /* ignore */
      }

      // Title card covers the reset so the viewer never sees it.
      setCard("title");
      try {
        for (const k of Object.keys(localStorage)) if (k.startsWith("mst")) localStorage.removeItem(k);
      } catch {
        /* ignore */
      }
      const signOutBtn = findByText("header button", "Sign out");
      if (signOutBtn) {
        signOutBtn.click();
        await waitFor(() => qs('header a[href="/login"]'), 8000).catch(() => null);
      }
      router.push("/login");
      await waitFor(() => qs('input[name="name"]'));
      await wait(3800);
      setCard(null);
      await wait(500);
      setCursor({ x: window.innerWidth * 0.78, y: window.innerHeight * 0.66, pulse: 0 });

      // 1. Sign in
      say(1, "Sign in", "Maya is a product manager. Today she is running a pilot-readiness meeting.");
      await typeInto(qs<HTMLInputElement>('input[name="name"]')!, "Maya Chen");
      await typeInto(qs<HTMLInputElement>('input[name="email"]')!, "maya@acme.com");
      await click(qs('main form button[type="submit"]')!);

      // 2. Record
      const titleInput = await waitFor(() => qs<HTMLInputElement>('input[placeholder^="Meeting title"]'));
      await wait(500);
      say(2, "Record", "Paper Trail records the meeting and labels who said what, and which team they are on.");
      await typeInto(titleInput, DEMO_TITLE, 32);
      await click(await waitFor(() => findByText("button", "Start recording")));
      say(2, "Record", "Risk and Engineering are deciding whether to launch an identity-check pilot.");
      for (let i = 0; i < DEMO_LINES.length; i++) {
        window.dispatchEvent(new CustomEvent("mst:demo-line", { detail: DEMO_LINES[i] }));
        await wait(1300);
      }
      await click(await waitFor(() => findByText("button", "Stop recording")));

      // 3. Summarize
      say(3, "Catch", "When the meeting ends, the AI flags when two teams say different things.");
      await click(await waitFor(() => findByText("button", "Summarize with AI")));
      const conflictsTitle = await waitFor(() => deepestWithText("Conflicts detected"), 15000);
      say(3, "⚠ Conflict caught", "Risk’s policy caps false positives at 2%. Engineering built to 5%.", true);
      await spotlight(conflictsTitle.closest<HTMLElement>('[class*="rounded"]') ?? conflictsTitle);
      await wait(3400);
      clearSpot();

      // 4. Conflicts + source
      say(4, "Trace", "Every conflict shows both sides, and where each claim came from.");
      await click(headerLink("/conflicts")!);
      const importBtn = await waitFor(
        () => findByText("button", "Import meeting data") ?? findByText("h2", "Risk requires a 2%"),
        10000,
      );
      if (importBtn.tagName === "BUTTON") await click(importBtn);
      const heading = await waitFor(() => findByText("h2", "Risk requires a 2%"), 12000);
      const li = heading.closest("li") as HTMLElement;
      await spotlight(li, 10);
      await wait(2200);
      clearSpot();
      const badges = Array.from(li.querySelectorAll<HTMLElement>('button[aria-haspopup="dialog"]'));
      if (badges.length > 0) {
        say(4, "Trace every claim to its source", "Engineering followed a vendor spec that says 5%.");
        await click(badges[badges.length - 1]);
        await waitFor(() => openSourcePanel());
        await wait(3300);
        await click(await waitFor(() => openPanelClose()));
        if (badges.length > 1) {
          say(4, "Trace every claim to its source", "Risk Policy v4 says 2%. Now both teams can see why they disagree.");
          await click(badges[0]);
          await waitFor(() => openSourcePanel());
          await wait(2500);
          await click(await waitFor(() => openPanelClose()));
        }
      }
      say(5, "Decide", "The team picks the right answer and marks the conflict resolved.");
      const resolvedBtn = Array.from(li.querySelectorAll<HTMLElement>("button")).find(
        (b) => b.textContent?.trim() === "Resolved",
      );
      if (resolvedBtn) {
        await click(resolvedBtn);
        const note = await waitFor(() => qs<HTMLInputElement>('input[placeholder^="How was it resolved"]', li));
        await typeInto(note, "Pilot paused until Eng retunes to 2%", 28);
        await click(await waitFor(() => findByText("button", "Mark resolved", li)));
      }
      await wait(1100);

      // 5. Decisions
      say(5, "Decide", "Paper Trail saves why: the sources and the discussion behind each decision.");
      await click(headerLink("/decisions")!);
      const decisionLink = await waitFor(() => qs<HTMLAnchorElement>('a[href="/decisions/d_003"]'));
      await click(decisionLink);
      await waitFor(() => window.location.pathname === "/decisions/d_003");
      await wait(1300);
      window.scrollTo({ top: 260, behavior: "smooth" });
      await wait(3300);

      // 6. Alignment
      say(6, "Measure alignment", "How fast conflicts get resolved, and how often decisions get re-opened.");
      await click(headerLink("/alignment")!);
      const tile = await waitFor(() => deepestWithText("Median time to resolve"), 8000).catch(() => null);
      if (tile) {
        await spotlight(tile.closest<HTMLElement>(".grid") ?? tile, 10);
      }
      await wait(3800);
      clearSpot();

      // End card
      setCaption(null);
      await showCard("end", 4500);
      console.info(`[demo] finished in ${Math.round((Date.now() - t0) / 1000)}s`);
    }

    run()
      .catch((err) => {
        if (!(err instanceof Aborted)) console.error("[demo] stopped:", err);
      })
      .finally(() => {
        try {
          sessionStorage.removeItem(DEMO_FLAG);
        } catch {
          /* ignore */
        }
        window.removeEventListener("keydown", onKey);
        document.body.style.paddingBottom = "";
        setRunning(false);
        setCaption(null);
        setCursor(null);
        setSpot(null);
        setCard(null);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!running) return null;

  return (
    <>
      <style>{`
        @keyframes demoRise { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes demoRipple { from { transform: scale(0.4); opacity: 0.7; } to { transform: scale(2.2); opacity: 0; } }
      `}</style>

      {/* Spotlight: dims the page except the highlighted element */}
      {spot ? (
        <div
          className="pointer-events-none fixed z-[80] rounded-3xl"
          style={{
            left: spot.x,
            top: spot.y,
            width: spot.w,
            height: spot.h,
            boxShadow: "0 0 0 3px rgba(255,255,255,0.95), 0 0 0 9999px rgba(8,12,24,0.58)",
            transition: "all 450ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        />
      ) : null}

      {/* Step caption: big lower third with step badge and progress */}
      {caption ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-6 z-[90] flex justify-center px-6">
          <div
            key={`${caption.step}|${caption.title}|${caption.sub ?? ""}`}
            style={{ animation: "demoRise 0.45s ease both" }}
            className={`flex w-full max-w-4xl items-center gap-5 rounded-3xl border bg-gray-950/95 px-7 py-5 text-white shadow-2xl ${
              caption.alert ? "border-amber-400/70" : "border-white/10"
            }`}
          >
            <div
              className={`flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-2xl leading-none ${
                caption.alert ? "bg-amber-500 text-gray-950" : "bg-accent text-white"
              }`}
            >
              <span className="text-[10px] font-semibold tracking-widest uppercase opacity-80">Step</span>
              <span className="mt-0.5 font-display text-2xl font-medium">{caption.step}</span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-display text-[32px] leading-tight font-medium">{caption.title}</p>
              {caption.sub ? <p className="mt-1 text-lg text-gray-300">{caption.sub}</p> : null}
            </div>
            <div className="hidden shrink-0 items-center gap-1.5 sm:flex" aria-hidden>
              {Array.from({ length: TOTAL_STEPS }, (_, i) => (
                <span
                  key={i}
                  className={`h-2 rounded-full transition-all ${
                    i + 1 === caption.step ? "w-6 bg-white" : i + 1 < caption.step ? "w-2 bg-white/70" : "w-2 bg-white/25"
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {cursor ? (
        <div
          className="pointer-events-none fixed top-0 left-0 z-[95]"
          style={{
            transform: `translate(${cursor.x}px, ${cursor.y}px)`,
            transition: "transform 480ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        >
          {cursor.pulse > 0 ? (
            <span
              key={cursor.pulse}
              className="absolute -top-4 -left-4 h-8 w-8 rounded-full bg-accent/40"
              style={{ animation: "demoRipple 0.6s ease-out both" }}
            />
          ) : null}
          <svg width="24" height="24" viewBox="0 0 24 24" className="relative drop-shadow-md" aria-hidden>
            <path d="M5 3l14 8-6 1.5L10.5 19 5 3z" fill="white" stroke="#111827" strokeWidth="1.6" strokeLinejoin="round" />
          </svg>
        </div>
      ) : null}

      <div
        className={`pointer-events-none fixed inset-0 z-[100] flex flex-col items-center justify-center bg-gray-950 text-white transition-opacity duration-500 ${
          card ? "opacity-100" : "opacity-0"
        }`}
      >
        <div className="mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-accent">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="h-8 w-8" aria-hidden>
            <circle cx="6" cy="18" r="2.5" />
            <circle cx="18" cy="6" r="2.5" fill="currentColor" />
            <path d="M8 16.5c3-1 2-7 8-9" />
          </svg>
        </div>
        <h1 className="font-display text-6xl font-medium tracking-tight">{BRAND}</h1>
        <p className="mt-4 text-2xl text-gray-200">{TAGLINE}</p>
        {card === "end" ? (
          <p className="mt-6 flex gap-3 text-lg font-medium text-gray-300">
            {["Record", "Catch", "Trace", "Decide"].map((w, i) => (
              <span key={w} className="flex items-center gap-3">
                {i > 0 ? <span className="text-gray-600">·</span> : null}
                {w}
              </span>
            ))}
          </p>
        ) : (
          <p className="mt-3 max-w-xl text-center text-lg text-gray-400">{SUBLINE}</p>
        )}
      </div>
    </>
  );
}
