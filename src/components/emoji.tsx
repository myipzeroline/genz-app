import Image from "next/image";
import { cx } from "@/lib/format";

type EmojiProps = {
  /** file name in /public/emoji without extension */
  name: string;
  size: number;
  className?: string;
  preload?: boolean;
};

/** Decorative 3D icon (Microsoft Fluent Emoji, MIT). Always paired with visible text. */
export function Emoji({ name, size, className, preload }: EmojiProps) {
  return (
    <Image
      src={`/emoji/${name}.png`}
      alt=""
      width={size}
      height={size}
      preload={preload}
      draggable={false}
      className={cx("h-auto select-none", className)}
    />
  );
}
