"use client";

import Image from "next/image";
import builtInLogo from "@/assets/brand/kick789-logo.webp";
import { cx } from "@/lib/format";
import { imageSrc } from "@/lib/media-ref";
import { useSiteInfo } from "@/lib/site-info";

/*
 * How big the logo stands in each place. The built-in Kick789 wordmark is wide (about 5.6 to 1), so it is
 * sized by width and shrinks with its box when the header runs short of room (a long balance on a 360 px
 * phone); a logo staff upload keeps the heights it always had.
 */
const SIZES = {
  header: { builtIn: "w-[9.5rem] min-[390px]:w-44 min-[420px]:w-[12.5rem]", uploaded: "h-[3.25rem] min-[375px]:h-14" },
  sheet: { builtIn: "w-[17.5rem]", uploaded: "h-24" },
  footer: { builtIn: "w-60", uploaded: "h-20" },
} as const;

/**
 * Every place asks for the header's copy (12.5rem wide): a page then fetches the wordmark once, and the
 * sign-in sheet (17.5rem) still gets more than two pixels for each of its own on any phone.
 */
const BUILT_IN_SIZES = "12.5rem";

/**
 * The site's logo: the one staff uploaded on the back office's branding page (with the name beside it
 * unless they hid it), else the built-in Kick789 wordmark, which spells the name itself.
 * `eager` for the copy at the top of the page.
 */
export function BrandMark({ place, eager = false }: { place: keyof typeof SIZES; eager?: boolean }) {
  const brand = useSiteInfo()?.brand;
  const logo = imageSrc(brand?.logo, 480);
  const size = SIZES[place];

  if (!logo) {
    return (
      <Image
        src={builtInLogo}
        alt={brand?.name ?? "Kick789"}
        sizes={BUILT_IN_SIZES}
        loading={eager ? "eager" : "lazy"}
        draggable={false}
        className={cx("block h-auto max-w-full", size.builtIn)}
      />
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
