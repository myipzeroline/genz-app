import Image, { type StaticImageData } from "next/image";
import type { ReactNode } from "react";
import { cx } from "@/lib/format";
import { Emoji } from "./emoji";

type SectionHeadingProps = {
  id: string;
  emoji: string;
  children: ReactNode;
  aside?: ReactNode;
  /**
   * A cut-out 3D object from the pussyKH art set. Turns the heading into a full-bleed signboard:
   * the object stands on the board's right end and carries the icon's job, so the emoji steps aside.
   */
  art?: StaticImageData;
  className?: string;
};

export function SectionHeading({ id, emoji, children, aside, art, className }: SectionHeadingProps) {
  if (art) {
    return (
      <div className={cx("signboard", className)}>
        <div className="min-w-0">
          <h2 id={id} className="font-display text-[1.3125rem] leading-tight text-cream">
            {children}
          </h2>
          {aside ? <div className="mt-0.5 leading-snug">{aside}</div> : null}
        </div>
        <Image src={art} alt="" sizes="6rem" draggable={false} className="signboard-art" />
      </div>
    );
  }

  return (
    <div className={cx("flex items-center justify-between gap-3", className)}>
      <h2 id={id} className="flex items-center gap-2 font-display text-[1.3125rem] leading-tight text-cream">
        <Emoji name={emoji} size={32} className="-my-1 w-8 shrink-0" />
        {children}
      </h2>
      {aside}
    </div>
  );
}
