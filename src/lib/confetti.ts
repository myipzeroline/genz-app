"use client";

/* canvas-confetti only accepts hex. These match gold-300, gold-400, gold-500, ruby-500 and cream. */
const BRAND_CONFETTI = ["#f6dd90", "#f2c458", "#dca23a", "#d32e40", "#f6f1e9"];

type BurstOptions = {
  particleCount?: number;
  spread?: number;
  startVelocity?: number;
  scalar?: number;
};

export function originOf(element: Element, yRatio = 0.5) {
  const rect = element.getBoundingClientRect();
  return {
    x: (rect.left + rect.width / 2) / window.innerWidth,
    y: (rect.top + rect.height * yRatio) / window.innerHeight,
  };
}

/** Loads the confetti library on first use so it stays out of the initial bundle. */
export async function burst(origin: { x: number; y: number }, options: BurstOptions = {}) {
  const { default: confetti } = await import("canvas-confetti");
  await confetti({
    particleCount: 130,
    spread: 72,
    startVelocity: 36,
    ticks: 220,
    scalar: 0.9,
    origin,
    colors: BRAND_CONFETTI,
    disableForReducedMotion: true,
    zIndex: 35,
    ...options,
  });
}

/**
 * The same burst drawn on a canvas of our own: inside a modal dialog, whose top layer covers the page's
 * confetti canvas. `origin` is a fraction of that canvas.
 */
export async function burstIn(canvas: HTMLCanvasElement, origin: { x: number; y: number }, options: BurstOptions = {}) {
  const { default: confetti } = await import("canvas-confetti");
  const fire = confetti.create(canvas, { resize: true, useWorker: false, disableForReducedMotion: true });
  await fire({
    particleCount: 110,
    spread: 80,
    startVelocity: 34,
    ticks: 230,
    scalar: 0.9,
    origin,
    colors: BRAND_CONFETTI,
    ...options,
  });
  fire.reset();
}
