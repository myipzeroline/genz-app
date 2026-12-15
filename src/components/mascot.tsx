"use client";

import Image, { type StaticImageData } from "next/image";
import happy from "@/assets/host/happy.webp";
import hello from "@/assets/host/hello.webp";
import joy from "@/assets/host/joy.webp";
import love from "@/assets/host/love.webp";
import sad from "@/assets/host/sad.webp";
import wow from "@/assets/host/wow.webp";
import { cx } from "@/lib/format";

/** The host's expressions: head and shoulders, standing on the bottom of a square. */
const FACES = { happy, hello, wow, love, joy, sad } satisfies Record<string, StaticImageData>;

export type MascotMood = keyof typeof FACES;

type MascotProps = {
  mood: MascotMood;
  /** Width in px. */
  size: number;
  /** Expressions to keep loaded so a change of mood never waits on a download. */
  moods?: readonly MascotMood[];
  /** A new value makes the host jump for joy once, e.g. the id of a fresh win. */
  tipKey?: string | null;
  preload?: boolean;
  className?: string;
};

/**
 * The Kick789 host, in the red-and-gold uniform and gold headset, whose face reacts to what just happened
 * (a spin, a win, an error). Purely decorative. Anything the host reacts to must also be said in text.
 */
export function Mascot({ mood, size, moods = [], tipKey = null, preload, className }: MascotProps) {
  const faces = moods.includes(mood) ? moods : [...moods, mood];

  // The outer span is the caller's to position; the inner one remounts on a new tipKey so the jump plays once per win.
  return (
    <span aria-hidden className={cx("inline-block shrink-0", className)} style={{ width: size }}>
      <span key={tipKey ?? "rest"} className={cx("relative block aspect-square", tipKey && "mascot-cheer")}>
        {faces.map((face) => (
          <Image
            key={face}
            src={FACES[face]}
            alt=""
            width={size}
            height={size}
            preload={preload && face === mood}
            draggable={false}
            className={cx("mascot-face absolute inset-0 size-full select-none", face === mood && "is-active")}
          />
        ))}
      </span>
    </span>
  );
}
