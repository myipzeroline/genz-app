/**
 * Where Kickoff's game pictures come from (kickoff_games.image: the providers' own servers). Pictures from
 * these hosts go through the site's image optimiser, which sends a small WebP the size of the tile instead
 * of the provider's full banner (40 to 230 KB each, a dozen on the home page and up to 60 in a provider's
 * sheet). A picture from any other host is shown as it is. No imports: next.config.ts reads this too.
 */
export const GAME_IMAGE_HOSTS = [
  "**.qtlauncher.com",
  "**.ppgames.net",
  "**.qgamelauncher.com",
  "frontgame.s3.ap-southeast-1.amazonaws.com",
  "**.qiangmingbao.net",
  "**.xprogame.com",
  "**.zhenwudadi.net",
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
