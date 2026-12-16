"use client";

import Image from "next/image";
import logo from "@/assets/brand/genz789-logo.webp";
import { cx } from "@/lib/format";
import { imageSrc } from "@/lib/media-ref";
import { SITE } from "@/lib/site";
import { useSiteInfo } from "@/lib/site-info";

/*
 * How big the logo stands in each place. The built-in logo is the owner's Genz789 artwork (the fox and the
 * lettering, about 3:1); in the header it gives way first when a long balance needs the room on a 360 px
 * phone. A logo staff upload keeps the heights it always had.
 */
const SIZES = {
  header: { builtIn: "h-9 min-[390px]:h-10", width: 120, uploaded: "h-[3.25rem] min-[375px]:h-14" },
  sheet: { builtIn: "h-20", width: 240, uploaded: "h-24" },
  footer: { builtIn: "h-14", width: 168, uploaded: "h-20" },
} as const;

/**
 * The site's logo: the one staff uploaded on the back office's branding page (with the name beside it
 * unless they hid it), else the built-in Genz789 logo. `eager` loads the header's at once (it is in the
 * first view of every page).
 */
export function BrandMark({ place, eager }: { place: keyof typeof SIZES; eager?: boolean }) {
  const brand = useSiteInfo()?.brand;
  const uploaded = imageSrc(brand?.logo, 480);
  const size = SIZES[place];

  if (!uploaded) {
    return (
      <Image
        src={logo}
        alt={brand?.name || SITE.name}
        sizes={`${size.width}px`}
        preload={eager}
        draggable={false}
        className={cx("block w-auto max-w-full object-contain object-left drop-shadow-[0_0.25rem_0.5rem_oklch(0.04_0.03_var(--velvet-h)/0.55)]", size.builtIn)}
      />
    );
  }

  return (
    <span className="inline-flex items-center gap-2">
      {/* The name is read out once: from the picture when staff hid the text, else from the text */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={uploaded} alt={brand?.hideName ? (brand.name ?? "") : ""} className={`${size.uploaded} w-auto max-w-44 object-contain`} />
      {brand?.hideName || !brand?.name ? null : <span>{brand.name}</span>}
    </span>
  );
}
