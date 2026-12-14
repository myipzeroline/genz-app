"use client";

import Image from "next/image";
import builtInLogo from "@/assets/brand/pussymobi-logo.webp";
import { imageSrc } from "@/lib/media-ref";
import { useSiteInfo } from "@/lib/site-info";

/**
 * The site's logo: the one staff uploaded on the back office's branding page (with the name beside it
 * unless they hid it), else the built-in PussyMobi wordmark, which spells the name itself.
 * `logoClassName` sets the height; `eager` for the copy at the top of the page.
 */
export function BrandMark({ logoClassName = "h-8", eager = false }: { logoClassName?: string; eager?: boolean }) {
  const brand = useSiteInfo()?.brand;
  const logo = imageSrc(brand?.logo, 480);

  if (!logo) {
    return (
      <Image
        src={builtInLogo}
        alt={brand?.name ?? "PussyMobi"}
        sizes="12rem"
        loading={eager ? "eager" : "lazy"}
        draggable={false}
        className={`${logoClassName} w-auto max-w-none`}
      />
    );
  }

  return (
    <span className="inline-flex items-center gap-2">
      {/* The name is read out once: from the picture when staff hid the text, else from the text */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={logo} alt={brand?.hideName ? (brand.name ?? "") : ""} className={`${logoClassName} w-auto max-w-44 object-contain`} />
      {brand?.hideName || !brand?.name ? null : <span>{brand.name}</span>}
    </span>
  );
}
