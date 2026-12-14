import Image from "next/image";
import { cx } from "@/lib/format";

export type GameIconName =
  | "fire"
  | "sparkle"
  | "money-bag"
  | "slot-machine"
  | "wheel"
  | "calendar"
  | "crown"
  | "handshake"
  | "trophy"
  | "home"
  | "gift"
  | "wallet"
  | "chat";

type GameIconProps = {
  name: GameIconName;
  size: number;
  className?: string;
  preload?: boolean;
};

/**
 * Glossy 3D icon from the site's painted art set (public/icons, 192px squares with the
 * object fitted inside). Decorative: always paired with visible text.
 */
export function GameIcon({ name, size, className, preload }: GameIconProps) {
  return (
    <Image
      src={`/icons/${name}.webp`}
      alt=""
      width={size}
      height={size}
      preload={preload}
      draggable={false}
      className={cx("select-none", className)}
    />
  );
}
