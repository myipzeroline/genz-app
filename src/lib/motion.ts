"use client";

import { useSyncExternalStore } from "react";
import { MOTION_EVENT, MOTION_STORAGE_KEY } from "./motion-script";

const QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(callback: () => void) {
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", callback);
  window.addEventListener(MOTION_EVENT, callback);
  return () => {
    media.removeEventListener("change", callback);
    window.removeEventListener(MOTION_EVENT, callback);
  };
}

const userChoseReduced = () => document.documentElement.dataset.motion === "reduced";
const reducedSnapshot = () => window.matchMedia(QUERY).matches || userChoseReduced();
const serverFalse = () => false;

/** True when the OS asks for reduced motion or the player turned motion down in the footer. */
export function useReducedMotion() {
  return useSyncExternalStore(subscribe, reducedSnapshot, serverFalse);
}

/** Only the in-app toggle, used to render the switch state. */
export function useUserReducedMotion() {
  return useSyncExternalStore(subscribe, userChoseReduced, serverFalse);
}

export function setUserReducedMotion(reduced: boolean) {
  const root = document.documentElement;
  if (reduced) root.dataset.motion = "reduced";
  else delete root.dataset.motion;
  try {
    window.localStorage.setItem(MOTION_STORAGE_KEY, reduced ? "reduced" : "full");
  } catch {
    // Preference still applies for this visit.
  }
  window.dispatchEvent(new Event(MOTION_EVENT));
}
