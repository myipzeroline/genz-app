"use client";

import { useSyncExternalStore } from "react";
import type { MascotMood } from "@/components/mascot";

/*
 * Game-style popups for the news a member must not miss: money in or out, a reward, a request staff now
 * have, or why something could not be done. One at a time, in the order they came; the host
 * (components/game-popup.tsx) shows them. Small confirmations (copied, signed out) stay toasts.
 */

export type PopupTone = "success" | "reward" | "info" | "error";

export type PopupAction = { label: string; href: string } | { label: string; contact: true } | { label: string; run: () => void };

export type PopupInput = {
  tone: PopupTone;
  title: string;
  /** shown large in gold: "฿500.30", "+20 แต้ม" */
  amount?: string;
  message?: string;
  /** a labelled note under the message, e.g. the staff's reason */
  detail?: { label: string; text: string } | null;
  /** a second button: go somewhere, open the contact sheet, or do something once the popup has closed */
  action?: PopupAction | null;
  /** the host's face; by default from the tone */
  mood?: MascotMood;
  /** the same news is shown once per visit (e.g. "deposit-123", told by two parts of the page) */
  key?: string;
  /** after it closes, e.g. put the cursor back in the field that was wrong */
  onClose?: () => void;
};

export type Popup = PopupInput & { id: number };

const EMPTY: readonly Popup[] = [];
let queue: readonly Popup[] = EMPTY;
let seq = 0;
const shown = new Set<string>();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

function show(input: PopupInput) {
  if (input.key) {
    if (shown.has(input.key)) return;
    shown.add(input.key);
  }
  queue = [...queue, { ...input, id: ++seq }];
  emit();
}

export const popup = {
  show,
  success: (p: Omit<PopupInput, "tone">) => show({ ...p, tone: "success" }),
  reward: (p: Omit<PopupInput, "tone">) => show({ ...p, tone: "reward" }),
  info: (p: Omit<PopupInput, "tone">) => show({ ...p, tone: "info" }),
  error: (p: Omit<PopupInput, "tone">) => show({ ...p, tone: "error" }),
  /** Close the popup showing; the next one in line follows. `then` runs once it has closed. */
  next(then?: () => void) {
    if (queue.length === 0) return;
    const closed = queue[0];
    queue = queue.length === 1 ? EMPTY : queue.slice(1);
    emit();
    // After the dialog has closed and handed focus back, so whatever these focus or open keeps it.
    for (const fn of [closed.onClose, then]) if (fn) setTimeout(fn, 60);
  },
};

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The popups waiting, the one showing first. */
export function usePopupQueue(): readonly Popup[] {
  return useSyncExternalStore(
    subscribe,
    () => queue,
    () => EMPTY,
  );
}
