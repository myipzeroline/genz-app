"use client";

import { cx } from "@/lib/format";
import { preloadImage } from "@/lib/live-emoji";
import { Emoji } from "./emoji";
import { useLive } from "./live-emoji";

export type MascotMood = "happy" | "wow" | "love" | "joy" | "sad";

const FACES: Record<MascotMood, string> = {
  happy: "grinning-cat-with-smiling-eyes",
  wow: "weary-cat",
  love: "smiling-cat-with-heart-eyes",
  joy: "cat-with-tears-of-joy",
  sad: "crying-cat",
};

/*
 * Animated host (/public/emoji/live/host-*.avif): the Fluent cat animation with the top hat baked
 * into every frame, tracked to the ears so it tilts and bobs with the head. love and joy open with
 * the hat tip. Built with the same hat rest pose as the static layer below.
 */
const HOST_LOOP_MS: Record<MascotMood, number> = { happy: 3066, wow: 2646, love: 3024, joy: 4116, sad: 3906 };
const HOST_LOOPS: Record<MascotMood, number> = { happy: 2, wow: 2, love: 1, joy: 1, sad: 1 };
/** Extra canvas around the face in the animated files, as a fraction of the face width */
const HOST_PAD_TOP = 0.449;
const HOST_PAD_RIGHT = 0.1406;
/** Headroom above the face in the layout box (the hat sits in it) */
const HEADROOM = 0.3;

const hostSrc = (mood: MascotMood) => `/emoji/live/host-${mood}.avif`;

/** Fetch a mood's animation ahead of time, e.g. the wheel result while the wheel is still spinning. */
export function preloadHostMood(mood: MascotMood) {
  preloadImage(hostSrc(mood));
}

type MascotProps = {
  mood: MascotMood;
  /** Face width in px. The top hat adds 30% of that above the face. */
  size: number;
  /** Expressions to keep loaded so a change of mood never waits on a download. */
  moods?: readonly MascotMood[];
  /** A new value makes the host tip his hat once, e.g. the id of a fresh win. */
  tipKey?: string | null;
  /** Play the animated host when motion is allowed. */
  live?: boolean;
  preload?: boolean;
  className?: string;
};

/**
 * The PussyMobi host: the brand cat in a showman's top hat (Microsoft Fluent Emoji 3D, MIT).
 * Purely decorative. Anything the host reacts to must also be said in text.
 */
export function Mascot({ mood, size, moods = [], tipKey = null, live = true, preload, className }: MascotProps) {
  const faces = moods.includes(mood) ? moods : [...moods, mood];
  const hat = Math.round(size * 0.62);
  const { ref, layerProps, anim } = useLive({
    src: hostSrc(mood),
    playKey: live ? `${mood}:${tipKey ?? ""}` : null,
    loopMs: HOST_LOOP_MS[mood],
    loops: HOST_LOOPS[mood],
  });

  // The outer span is the caller's to position; the inner one anchors the hat to the face.
  return (
    <span aria-hidden className={cx("inline-block shrink-0", className)} style={{ width: size }}>
      <span
        ref={ref}
        {...layerProps}
        className="relative block"
        style={{ ...layerProps.style, paddingTop: Math.round(size * HEADROOM) }}
      >
        <span className="live-static block">
          <span className="relative block aspect-square">
            {faces.map((face) => (
              <Emoji
                key={face}
                name={FACES[face]}
                size={size}
                preload={preload && face === mood}
                className={cx("mascot-face absolute inset-0 w-full", face === mood && "is-active")}
              />
            ))}
          </span>
          {/* Remounts on a new tipKey so the hat tip replays once per win */}
          <span
            key={tipKey ?? "rest"}
            className={cx("mascot-hat absolute block", tipKey && "is-tipping")}
            style={{ left: Math.round(size * 0.386), top: Math.round(size * 0.103), width: hat }}
          >
            <Emoji name="top-hat" size={hat} className="w-full" />
          </span>
        </span>
        {anim ? (
          // eslint-disable-next-line @next/next/no-img-element -- animated AVIF has to bypass the image optimizer
          <img
            key={anim.key}
            src={anim.src}
            alt=""
            draggable={false}
            decoding="async"
            loading="lazy"
            onLoad={anim.onLoad}
            onError={anim.onError}
            onAnimationEnd={anim.onAnimationEnd}
            className="live-anim absolute left-0 h-auto max-w-none select-none"
            style={{
              top: -Math.round(size * (HOST_PAD_TOP - HEADROOM)),
              width: Math.round(size * (1 + HOST_PAD_RIGHT)),
            }}
          />
        ) : null}
      </span>
    </span>
  );
}
