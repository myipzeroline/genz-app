"use client";

import Image from "next/image";
import logo from "@/assets/brand/default-logo.webp";
import { cx } from "@/lib/format";
import { imageSrc } from "@/lib/media-ref";
import { SITE } from "@/lib/site";
import { useSiteInfo } from "@/lib/site-info";

/*
 * How big the logo stands in each place. The built-in logo is a neutral square mark (a gold chip) that
 * names no brand; a logo staff upload keeps the heights it always had.
 */
const SIZES = {
  header: { builtIn: "size-10", width: 40, uploaded: "h-[3.25rem] min-[375px]:h-14" },
  sheet: { builtIn: "size-20", width: 80, uploaded: "h-24" },
  footer: { builtIn: "size-14", width: 56, uploaded: "h-20" },
} as const;

/**
 * The site's logo: the one staff uploaded on the back office's branding page, else the built-in mark;
 * the name staff set (else, beside the built-in mark, the built-in one) stands beside it unless they hid it. `eager` loads the header's at once (it is in
 * the first view of every page).
 */
export function BrandMark({ place, eager }: { place: keyof typeof SIZES; eager?: boolean }) {
  const brand = useSiteInfo()?.brand;
  const uploaded = imageSrc(brand?.logo, 480);
  const size = SIZES[place];

  // Beside the built-in mark, which names nothing, the built-in name stands in until staff write one.
  const name = brand?.hideName ? null : (brand?.name ?? (uploaded ? null : SITE.name));

  return (
    <span className="inline-flex max-w-full min-w-0 items-center gap-2">
      {/* The name is read out once: from the text when it shows, else from the picture */}
      {uploaded ? (
        // Shrinks with the room the header leaves it (min-w-0), scaled whole and held to the left, rather than
        // spilling under the language and sign-in buttons when their words are long (Burmese) or the phone narrow.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={uploaded} alt={name ? "" : (brand?.name ?? "")} className={`${size.uploaded} w-auto min-w-0 max-w-44 object-contain object-left`} />
      ) : (
        <Image src={logo} alt={name ? "" : (brand?.name ?? SITE.name)} sizes={`${size.width}px`} preload={eager} draggable={false} className={cx("block shrink-0", size.builtIn)} />
      )}
      {name ? <span className="truncate">{name}</span> : null}
    </span>
  );
}
