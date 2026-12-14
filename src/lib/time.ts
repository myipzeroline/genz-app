"use client";

import { useSyncExternalStore } from "react";
import { addDays, dayKey } from "./format";

/*
 * Time is read through external stores so nothing time-dependent runs during
 * prerendering. On the server these hooks return null.
 */

function subscribeDay(callback: () => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const schedule = () => {
    const now = new Date();
    const next = new Date(now);
    next.setHours(24, 0, 1, 0);
    timer = setTimeout(() => {
      callback();
      schedule();
    }, next.getTime() - now.getTime());
  };
  schedule();
  const onVisible = () => {
    if (document.visibilityState === "visible") callback();
  };
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", onVisible);
  };
}

const todaySnapshot = () => dayKey(new Date());
const yesterdaySnapshot = () => dayKey(addDays(new Date(), -1));
const nullSnapshot = () => null;

export function useToday(): string | null {
  return useSyncExternalStore(subscribeDay, todaySnapshot, nullSnapshot);
}

export function useYesterday(): string | null {
  return useSyncExternalStore(subscribeDay, yesterdaySnapshot, nullSnapshot);
}

function subscribeSecond(callback: () => void) {
  const id = setInterval(callback, 1000);
  return () => clearInterval(id);
}

const secondSnapshot = () => Math.floor(Date.now() / 1000);
const noopSubscribe = () => () => {};

/** Current unix seconds, ticking once a second while enabled. */
export function useClockSeconds(enabled: boolean): number | null {
  return useSyncExternalStore(
    enabled ? subscribeSecond : noopSubscribe,
    enabled ? secondSnapshot : nullSnapshot,
    nullSnapshot,
  );
}

export function secondsUntilMidnight(nowSeconds: number) {
  const now = new Date(nowSeconds * 1000);
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  return Math.max(0, Math.round((midnight.getTime() - now.getTime()) / 1000));
}
