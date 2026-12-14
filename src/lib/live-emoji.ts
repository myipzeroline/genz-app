/*
 * Animated Microsoft Fluent Emoji (MIT, github.com/microsoft/fluentui-emoji-animated),
 * converted to AVIF in /public/emoji/live. Values are one loop in milliseconds.
 * Every loop starts and ends on the frame closest to the matching static PNG in /public/emoji,
 * so switching between the two never pops. Used by the promo banner art; build more with
 * scripts/build-live-emoji.py.
 */
export const LIVE_LOOP_MS: Readonly<Record<string, number>> = {
  "ferris-wheel": 3024,
  handshake: 2688,
};

export const liveSrc = (name: string) => `/emoji/live/${name}.avif`;

/** Warms the browser cache so an animation can start the moment it is needed. */
export function preloadImage(src: string) {
  const img = new Image();
  img.decoding = "async";
  img.src = src;
}
