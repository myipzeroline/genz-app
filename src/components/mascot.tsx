"use client";

import { cx } from "@/lib/format";
import { Emoji } from "./emoji";

export type MascotMood = "happy" | "wow" | "love" | "joy" | "sad";

/** The host's faces (Microsoft Fluent Emoji 3D, MIT). */
const FACES: Record<MascotMood, string> = {
  happy: "face-grinning",
  wow: "face-wow",
  love: "face-heart-eyes",
  joy: "face-partying",
  sad: "face-crying",
};

type MascotProps = {
  mood: MascotMood;
  /** Face width in px. */
  size: number;
  /** Expressions to keep loaded so a change of mood never waits on a download. */
  moods?: readonly MascotMood[];
  /** A new value makes the host jump for joy once, e.g. the id of a fresh win. */
  tipKey?: string | null;
  preload?: boolean;
  className?: string;
};

/**
 * The Kick789 host: a 3D face that reacts to what just happened (a spin, a win, an error).
 * Purely decorative. Anything the host reacts to must also be said in text.
 */
export function Mascot({ mood, size, moods = [], tipKey = null, preload, className }: MascotProps) {
  const faces = moods.includes(mood) ? moods : [...moods, mood];

  // The outer span is the caller's to position; the inner one remounts on a new tipKey so the jump plays once per win.
  return (
    <span aria-hidden className={cx("inline-block shrink-0", className)} style={{ width: size }}>
      <span key={tipKey ?? "rest"} className={cx("relative block aspect-square", tipKey && "mascot-cheer")}>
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
    </span>
  );
}
