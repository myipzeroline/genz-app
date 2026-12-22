"use client";

import Image from "next/image";
import { cx } from "@/lib/format";
import { iconSrc, type GameIconName } from "@/lib/theme-art";
import { useArtFamily } from "@/lib/theme-art-context";

export type { GameIconName };

type GameIconProps = {
  name: GameIconName;
  size: number;
  className?: string;
  preload?: boolean;
};

/**
 * Glossy 3D icon from the painted art set, in the colour theme's paint (public/theme-art/<set>/<family>/icons,
 * 192px squares with the object fitted inside). Decorative: always paired with visible text.
 */
export function GameIcon({ name, size, className, preload }: GameIconProps) {
  const family = useArtFamily();
  return (
    <Image
      src={iconSrc(family, name)}
      alt=""
      width={size}
      height={size}
      preload={preload}
      draggable={false}
      className={cx("select-none", className)}
    />
  );
}

