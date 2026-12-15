import Image, { type StaticImageData } from "next/image";
import type { ReactNode } from "react";
import { cx } from "@/lib/format";

type SectionHeadingProps = {
  id: string;
  children: ReactNode;
  aside?: ReactNode;
  /**
   * A cut-out 3D object from the painted art set. It stands on the right end of a full-bleed signboard
   * and breaks out over its top edge.
   */
  art: StaticImageData;
  className?: string;
};

export function SectionHeading({ id, children, aside, art, className }: SectionHeadingProps) {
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
