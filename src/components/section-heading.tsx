import Image, { type StaticImageData } from "next/image";
import type { ReactNode } from "react";
import { cx } from "@/lib/format";

type SectionHeadingProps = {
  id: string;
  children: ReactNode;
  aside?: ReactNode;
  /** A cut-out piece from the painted art set, standing on the far end of the heading's gold rule. */
  art: StaticImageData;
  className?: string;
};

export function SectionHeading({ id, children, aside, art, className }: SectionHeadingProps) {
  return (
    <div className={cx("signboard", className)}>
      <div className="min-w-0">
        <h2 id={id} className="font-display text-[1.5rem] leading-tight text-balance text-cream [&:lang(km)]:leading-[1.45] [&:lang(lo)]:leading-[1.45]">
          {children}
        </h2>
        {aside ? <div className="mt-1 leading-snug">{aside}</div> : null}
      </div>
      <Image src={art} alt="" sizes="6rem" draggable={false} className="signboard-art" />
    </div>
  );
}
