"use client";

import { cx } from "@/lib/format";
import { imageSrc } from "@/lib/media-ref";
import { SITE } from "@/lib/site";
import { useSiteInfo } from "@/lib/site-info";

/*
 * How big the logo stands in each place. Until staff upload a logo, the site's name is set as a wordmark,
 * sized by type and cut short when the header runs out of room (a long balance on a 360 px phone); a logo
 * staff upload keeps the heights it always had.
 */
const SIZES = {
  header: { builtIn: "text-2xl min-[390px]:text-[1.75rem]", uploaded: "h-[3.25rem] min-[375px]:h-14" },
  sheet: { builtIn: "text-4xl", uploaded: "h-24" },
  footer: { builtIn: "text-3xl", uploaded: "h-20" },
} as const;

/**
 * The site's logo: the one staff uploaded on the back office's branding page (with the name beside it
 * unless they hid it), else the site's name set as a wordmark. `eager` is kept for the callers' sake.
 */
export function BrandMark({ place }: { place: keyof typeof SIZES; eager?: boolean }) {
  const brand = useSiteInfo()?.brand;
  const logo = imageSrc(brand?.logo, 480);
  const size = SIZES[place];

  if (!logo) {
    return (
      <span className={cx("block max-w-full truncate font-display leading-none font-bold tracking-tight text-gold-300 uppercase", size.builtIn)}>
        {brand?.name || SITE.name}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-2">
      {/* The name is read out once: from the picture when staff hid the text, else from the text */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={logo} alt={brand?.hideName ? (brand.name ?? "") : ""} className={`${size.uploaded} w-auto max-w-44 object-contain`} />
      {brand?.hideName || !brand?.name ? null : <span>{brand.name}</span>}
    </span>
  );
}
