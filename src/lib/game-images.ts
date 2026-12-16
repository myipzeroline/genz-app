/**
 * Where AMB SuperAPI's game pictures come from (game_catalog.img: AMB's own image storage). Pictures from
 * these hosts go through the site's image optimiser, which sends a small WebP the size of the tile instead
 * of the full picture (a dozen on the home page and up to 60 in a provider's sheet). A picture from any
 * other host is shown as it is. No imports: next.config.ts reads this too.
 */
export const GAME_IMAGE_HOSTS = [
  "superapi-products.s3-ap-southeast-1.amazonaws.com",
  "superapi-products.s3.ap-southeast-1.amazonaws.com",
] as const;

/** Whether the image optimiser takes this picture (next.config.ts's remotePatterns: https, these hosts; "**." is any subdomain). */
export function optimisable(src: string): boolean {
  let url: URL;
  try {
    url = new URL(src);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  return GAME_IMAGE_HOSTS.some((h) => (h.startsWith("**.") ? url.hostname.endsWith(h.slice(2)) : url.hostname === h));
}
