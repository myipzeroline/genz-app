"use client";

import Link from "next/link";
import { useEffect, useId, useRef } from "react";
import { useI18n } from "@/i18n/client";
import { burstIn } from "@/lib/confetti";
import { useReducedMotion } from "@/lib/motion";
import { popup, usePopupQueue, type PopupTone } from "@/lib/popup";
import { useUI } from "@/lib/ui";
import { Mascot, type MascotMood } from "./mascot";

const MOOD: Record<PopupTone, MascotMood> = { success: "joy", reward: "love", info: "happy", error: "sad" };

/**
 * The game popup: the host cat reacts, the news says itself in large type (the amount in gold), and good
 * news gets turning light rays and a burst of confetti. Built on the native <dialog> like the sheets
 * (focus trap, Escape, top layer). Popups queue: closing one shows the next.
 */
export function GamePopupHost() {
  const queue = usePopupQueue();
  const current = queue[0] ?? null;
  const waiting = queue.length - 1;
  const ref = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const { t, href } = useI18n();
  const { openContact } = useUI();
  const titleId = useId();
  const textId = useId();
  const celebrate = current?.tone === "success" || current?.tone === "reward";

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (current && !dialog.open) dialog.showModal();
    if (!current && dialog.open) dialog.close();
  }, [current]);

  // One burst per piece of good news, from behind the host.
  const burstFor = celebrate && !reduced ? current?.id : undefined;
  useEffect(() => {
    if (burstFor === undefined || !canvas.current || !stage.current) return;
    const box = stage.current.getBoundingClientRect();
    const origin = { x: (box.left + box.width / 2) / window.innerWidth, y: (box.top + box.height * 0.45) / window.innerHeight };
    void burstIn(canvas.current, origin);
  }, [burstFor]);

  const close = () => popup.next();
  const mood = current ? (current.mood ?? MOOD[current.tone]) : "happy";
  const action = current?.action ?? null;

  return (
    <dialog
      ref={ref}
      className="game-popup"
      role={current?.tone === "error" ? "alertdialog" : undefined}
      aria-labelledby={titleId}
      aria-describedby={current?.message ? textId : undefined}
      onClose={() => popup.next()}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <canvas ref={canvas} className="pointer-events-none fixed inset-0 size-full" aria-hidden />
      {current ? (
        <div key={current.id} className="game-popup-card" data-tone={current.tone}>
          <div ref={stage} className="game-popup-stage" aria-hidden>
            {celebrate ? <span className="game-popup-rays" /> : null}
            <Mascot mood={mood} size={96} moods={[mood]} tipKey={celebrate ? `p${current.id}` : null} live={!reduced} preload className="relative" />
          </div>
          <h2 id={titleId} className="font-display text-[1.4375rem] leading-tight text-balance text-cream">
            {current.title}
          </h2>
          {current.amount ? <p className="gold-type mt-1.5 font-display text-[2.25rem] leading-none font-bold tabular-nums">{current.amount}</p> : null}
          {current.message ? (
            <p id={textId} className="mt-2.5 text-[0.9375rem] leading-relaxed text-pretty text-mist">
              {current.message}
            </p>
          ) : null}
          {current.detail ? (
            <div className="mt-3 rounded-2xl bg-velvet-950/80 px-3.5 py-2.5 text-left">
              <p className="text-xs text-dust">{current.detail.label}</p>
              <p className="mt-0.5 text-sm break-words text-cream">{current.detail.text}</p>
            </div>
          ) : null}
          <div className="mt-5 flex flex-col gap-1.5">
            {action && "href" in action ? (
              <Link href={href(action.href)} onClick={close} autoFocus className="btn btn-lg btn-ruby gloss w-full">
                {action.label}
              </Link>
            ) : action ? (
              <button
                type="button"
                autoFocus
                onClick={() => popup.next("run" in action ? action.run : openContact)}
                className="btn btn-lg btn-ruby gloss w-full"
              >
                {action.label}
              </button>
            ) : null}
            <button
              type="button"
              autoFocus={!action}
              onClick={close}
              className={action ? "btn btn-ghost min-h-11 w-full" : current.tone === "error" ? "btn btn-lg btn-outline w-full" : "btn btn-lg btn-gold w-full"}
            >
              {waiting > 0 ? t("ถัดไป ({n})", { n: waiting }) : t("ตกลง")}
            </button>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
