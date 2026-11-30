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
// tours decisions and alignment, with a moving cursor and captions, in about
// 80 seconds. Screen-record it once and you have the video. Esc stops it.
//
// It drives the real UI (clicks real buttons, types into real inputs). It is
// inert unless the URL has ?demo=1, so it never affects normal use.

type CardKind = "title" | "end" | null;
interface CursorState {
  x: number;
  y: number;
  pulse: number;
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
  const [caption, setCaption] = useState<string | null>(null);
  const [card, setCard] = useState<CardKind>(null);
  const [running, setRunning] = useState(false);
  const [cursor, setCursor] = useState<CursorState | null>(null);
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

    const say = (text: string | null) => setCaption(text);

    async function moveTo(el: Element) {
      el.scrollIntoView({ block: "center", behavior: "smooth" });
      await wait(550);
      const r = el.getBoundingClientRect();
      setCursor((c) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2, pulse: c?.pulse ?? 0 }));
      await wait(750);
    }
    async function click(el: HTMLElement) {
      await moveTo(el);
      pulseRef.current += 1;
      setCursor((c) => (c ? { ...c, pulse: pulseRef.current } : c));
      await wait(180);
      el.click();
      await wait(300);
    }
    async function typeInto(el: HTMLInputElement | HTMLTextAreaElement, text: string, perChar = 45) {
      await moveTo(el);
      el.focus();
      let cur = "";
      for (const ch of text) {
        cur += ch;
        setNativeValue(el, cur);
        await wait(perChar);
      }
      await wait(250);
    }
    async function showCard(kind: Exclude<CardKind, null>, ms: number) {
      setCard(kind);
      await wait(ms);
    }

    async function run() {
      const t0 = Date.now();
      setRunning(true);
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
      await wait(3600);
      setCard(null);
      await wait(500);

      setCursor({ x: window.innerWidth * 0.78, y: window.innerHeight * 0.72, pulse: 0 });

      // 1. Sign in
      say("Step 1 · Sign in. No passwords, no fuss.");
      await typeInto(qs<HTMLInputElement>('input[name="name"]')!, "Maya Chen");
      await typeInto(qs<HTMLInputElement>('input[name="email"]')!, "maya@acme.com");
      await click(qs('main form button[type="submit"]')!);

      // 2. Record
      const titleInput = await waitFor(() => qs<HTMLInputElement>('input[placeholder^="Meeting title"]'));
      await wait(600);
      say("Step 2 · Hit record. Paper Trail listens while your team talks.");
      await typeInto(titleInput, DEMO_TITLE, 35);
      await click(await waitFor(() => findByText("button", "Start recording")));
      say("A Risk × Engineering pilot-readiness check, live.");
      for (let i = 0; i < DEMO_LINES.length; i++) {
        window.dispatchEvent(new CustomEvent("mst:demo-line", { detail: DEMO_LINES[i] }));
        await wait(1500);
      }
      await click(await waitFor(() => findByText("button", "Stop recording")));

      // 3. Summarize
      say("Step 3 · One click. The AI reads between the lines…");
      await click(await waitFor(() => findByText("button", "Summarize with AI")));
      const conflictsCard = await waitFor(() => deepestWithText("Conflicts detected"), 15000);
      say("⚠ Conflict flagged: Risk says 2%. Engineering built to 5%.");
      conflictsCard.scrollIntoView({ block: "center", behavior: "smooth" });
      await wait(5200);

      // 4. Conflicts + source
      say("Step 4 · Every conflict, both sides, with receipts.");
      await click(headerLink("/conflicts")!);
      const importBtn = await waitFor(() => findByText("button", "Import meeting data") ?? findByText("h2", "Risk requires a 2%"), 10000);
      if (importBtn.tagName === "BUTTON") await click(importBtn);
      const heading = await waitFor(() => findByText("h2", "Risk requires a 2%"), 12000);
      const li = heading.closest("li") as HTMLElement;
      await moveTo(li);
      await wait(1200);
      const badges = Array.from(li.querySelectorAll<HTMLElement>('button[aria-haspopup="dialog"]'));
      if (badges.length > 0) {
        say("One click shows the source: the vendor spec says 5%.");
        await click(badges[badges.length - 1]);
        await waitFor(() => openSourcePanel());
        await wait(4200);
        await click(await waitFor(() => openPanelClose()));
        if (badges.length > 1) {
          say("…and Risk Policy v4 says 2%. Now everyone can see why.");
          await click(badges[0]);
          await waitFor(() => openSourcePanel());
          await wait(3200);
          await click(await waitFor(() => openPanelClose()));
        }
      }
      say("Track it from open to resolved.");
      const resolvedBtn = Array.from(li.querySelectorAll<HTMLElement>("button")).find(
        (b) => b.textContent?.trim() === "Resolved",
      );
      if (resolvedBtn) {
        await click(resolvedBtn);
        const note = await waitFor(() => qs<HTMLInputElement>('input[placeholder^="How was it resolved"]', li));
        await typeInto(note, "Pilot paused until Eng retunes to 2%", 30);
        await click(await waitFor(() => findByText("button", "Mark resolved", li)));
      }
      await wait(1200);

      // 5. Decisions
      say("Step 5 · Decisions are logged, with the sources and the exact discussion behind them.");
      await click(headerLink("/decisions")!);
      const decisionLink = await waitFor(() => qs<HTMLAnchorElement>('a[href="/decisions/d_003"]'));
      await click(decisionLink);
      await waitFor(() => window.location.pathname === "/decisions/d_003");
      await wait(1500);
      window.scrollTo({ top: 260, behavior: "smooth" });
      await wait(3800);

      // 6. Alignment
      say("Step 6 · And see whether your teams are actually getting aligned.");
      await click(headerLink("/alignment")!);
      await waitFor(() => findByText("main", "Median time to resolve"), 8000).catch(() => null);
      await wait(4500);

      // End card
      say(null);
      await showCard("end", 5000);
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
        setRunning(false);
        setCaption(null);
        setCursor(null);
        setCard(null);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!running) return null;

  return (
    <>
      <style>{`
        @keyframes demoFade { from { opacity: 0; transform: translate(-50%, 8px); } to { opacity: 1; transform: translate(-50%, 0); } }
        @keyframes demoRipple { from { transform: scale(0.4); opacity: 0.7; } to { transform: scale(2.2); opacity: 0; } }
      `}</style>

      {caption ? (
        <div
          key={caption}
          style={{ animation: "demoFade 0.45s ease both" }}
          className="pointer-events-none fixed bottom-8 left-1/2 z-[90] max-w-3xl -translate-x-1/2 rounded-2xl bg-gray-900/92 px-6 py-3.5 text-center text-lg font-medium text-white shadow-2xl"
        >
          {caption}
        </div>
      ) : null}

      {cursor ? (
        <div
          className="pointer-events-none fixed top-0 left-0 z-[95]"
          style={{
            transform: `translate(${cursor.x}px, ${cursor.y}px)`,
            transition: "transform 650ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        >
          {cursor.pulse > 0 ? (
            <span
              key={cursor.pulse}
              className="absolute -top-4 -left-4 h-8 w-8 rounded-full bg-accent/40"
              style={{ animation: "demoRipple 0.6s ease-out both" }}
            />
          ) : null}
          <svg width="22" height="22" viewBox="0 0 24 24" className="relative drop-shadow-md" aria-hidden>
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
        <p className="mt-2 text-base text-gray-400">{card === "end" ? "Every claim, traced to its source." : SUBLINE}</p>
      </div>
    </>
  );
}
