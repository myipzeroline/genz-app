import Image, { type ImageProps } from "next/image";
import { imageSrc, isCdnUrl } from "@/lib/media-ref";

/**
 * next/image for a stored picture reference (src/lib/media-ref). A CDN picture is fetched straight
 * from the CDN at `cdnWidth` pixels (the CDN resizes it and picks the format); the site's own
 * pictures go through Next's image optimizer as usual.
 */
export function Picture({ src, alt, cdnWidth = 640, unoptimized, ...props }: Omit<ImageProps, "src"> & { src: string; cdnWidth?: number }) {
  const cdn = isCdnUrl(src);
  return <Image {...props} src={imageSrc(src, cdnWidth) ?? src} alt={alt} unoptimized={cdn || unoptimized} />;
}
