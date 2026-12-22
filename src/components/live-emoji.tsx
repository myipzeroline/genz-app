"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type AnimationEvent, type CSSProperties } from "react";
import { cx } from "@/lib/format";
import { LIVE_LOOP_MS, liveSrc } from "@/lib/live-emoji";
import { useReducedMotion } from "@/lib/motion";
import { Emoji } from "./emoji";

const subscribeNothing = () => () => {};

/** False on the server and during hydration, true afterwards. */
function useIsClient() {
  return useSyncExternalStore(
    subscribeNothing,
    () => true,
    () => false,
  );
}

type LiveOptions = {
  src: string;
  /** A new key starts a fresh run; null stops it. */
  playKey: string | null;
  loopMs: number;
  /** Loops before settling back on the static image. Infinity runs until playKey changes. */
  loops: number;
  onDone?: () => void;
};

/**
 * Plays an animated image over its static twin. The animation fades in once decoded; a finite run
 * fades out over the static image right at a loop boundary (see .live-anim in globals.css).
 * Runs only on screen, never on the server, under reduced motion, or with the in-app motion toggle off.
 * Attach `ref` to the element that holds both layers.
 */
export function useLive({ src, playKey, loopMs, loops, onDone }: LiveOptions) {
  const isClient = useIsClient();
  const reduced = useReducedMotion();
  const [inView, setInView] = useState(false);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [endedKey, setEndedKey] = useState<string | null>(null);
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  });

  // Off-screen animations neither download nor play.
  const ref = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.25 });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const key = isClient && !reduced && inView ? playKey : null;
  const mounted = key !== null && endedKey !== key;
  const playing = mounted && loadedKey === key;
  const finite = Number.isFinite(loops);

  function finish(runKey: string) {
    setEndedKey(runKey);
    onDoneRef.current?.();
  }

  return {
    ref,
    /** Spread on the element that holds both layers */
    layerProps: {
      "data-live": playing ? "playing" : mounted ? "loading" : undefined,
      "data-finite": finite || undefined,
      style: finite ? ({ "--live-ms": `${Math.round(loopMs * loops)}ms` } as CSSProperties) : undefined,
    },
    anim:
      key !== null && mounted
        ? {
            key,
            src,
            onLoad: () => setLoadedKey(key),
            onError: () => finish(key),
            onAnimationEnd: (event: AnimationEvent<HTMLImageElement>) => {
              if (event.animationName === "live-out") finish(key);
            },
          }
        : null,
  };
}

type LiveEmojiProps = {
  /** File name in /public/emoji (static) and /public/emoji/live (animated) */
  name: string;
  size: number;
  /** A new key plays the animation (when one exists); null shows the static image. */
  playKey: string | null;
  loops?: number;
  onDone?: () => void;
  /** Size and position of the whole emoji */
  className?: string;
  preload?: boolean;
};

/** A Fluent emoji that can come alive: static PNG by default, animated AVIF while playKey is set. */
export function LiveEmoji({ name, size, playKey, loops = Infinity, onDone, className, preload }: LiveEmojiProps) {
  const loopMs = LIVE_LOOP_MS[name];
  const { ref, layerProps, anim } = useLive({
    src: liveSrc(name),
    playKey: loopMs ? playKey : null,
    loopMs: loopMs ?? 0,
    loops,
    onDone,
  });

  return (
    <span className={cx("block", className)}>
      <span ref={ref} className="relative block" {...layerProps}>
        <span className="live-static block">
          <Emoji name={name} size={size} preload={preload} className="w-full" />
        </span>
        {anim ? (
          // eslint-disable-next-line @next/next/no-img-element -- animated AVIF has to bypass the image optimizer
          <img
            key={anim.key}
            src={anim.src}
            alt=""
            draggable={false}
            decoding="async"
            onLoad={anim.onLoad}
            onError={anim.onError}
            onAnimationEnd={anim.onAnimationEnd}
            className="live-anim absolute inset-0 h-auto w-full select-none"
          />
        ) : null}
      </span>
    </span>
  );
}
