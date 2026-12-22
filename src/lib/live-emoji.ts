/*
 * Animated Microsoft Fluent Emoji (MIT, github.com/microsoft/fluentui-emoji-animated), converted to AVIF in
 * /public/emoji/live (taken from the sister site PussyMobi, which builds them with its
 * scripts/build-live-emoji.py). Values are one loop in milliseconds. Every loop starts and ends on the frame
 * closest to the matching static PNG in /public/emoji, so switching between the two never pops. Used by the
 * home slides' art; an emoji without an entry here stays still.
 */
export const LIVE_LOOP_MS: Readonly<Record<string, number>> = {
  handshake: 2688,
};

export const liveSrc = (name: string) => `/emoji/live/${name}.avif`;
