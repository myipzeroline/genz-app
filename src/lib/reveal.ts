"use client";

import { useEffect, useRef, useState } from "react";

/**
 * When to play a piece's one moment of motion (globals.css, [data-reveal]): at once when the piece is already
 * on screen (or motion is reduced), otherwise held at its start until it scrolls into view. The third value
 * says whether it is on screen now, so the light that keeps moving in it can rest while it is not ([data-play]).
 */
export function useReveal<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [state, setState] = useState<"ready" | "go" | undefined>(undefined);
  const [onScreen, setOnScreen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const watch = new IntersectionObserver(([entry]) => setOnScreen(!!entry?.isIntersecting));
    watch.observe(el);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "reduced";
    if (still || el.getBoundingClientRect().top < window.innerHeight * 0.85) {
      setState("go");
      return () => watch.disconnect();
    }
    setState("ready");
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        setState("go");
        observer.disconnect();
      },
      { threshold: 0.3 },
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      watch.disconnect();
    };
  }, []);
  return [ref, state, onScreen] as const;
}
