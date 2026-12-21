import { timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { revalidateToken } from "@/server/game-secret";

/**
 * On-demand revalidation for the back office. When staff save the theme, the site's name or pictures, a
 * setting, a banner, a promotion or the game lobby, the back office posts here, and the cached copies those
 * tags cover are dropped. The next page then shows the change instead of waiting out the cache (a minute).
 * The bearer token is derived from GAME_SECRET_KEY, which both apps share (server/game-secret.ts).
 *
 * The tags are the ones this site's cached reads carry (server/public.ts, lobby.ts, theme.ts).
 */
const TAGS = new Set(["settings", "content", "wins"]);

const authorized = (header: string | null) => {
  const token = revalidateToken();
  const sent = /^Bearer ([0-9a-f]{64})$/.exec(header ?? "")?.[1];
  return !!token && !!sent && timingSafeEqual(Buffer.from(sent, "hex"), Buffer.from(token, "hex"));
};

export async function POST(request: Request) {
  if (!authorized(request.headers.get("authorization"))) return new Response(null, { status: 401 });
  const body = (await request.json().catch(() => null)) as { tags?: unknown } | null;
  const tags = Array.isArray(body?.tags) ? [...new Set(body.tags.filter((t): t is string => typeof t === "string" && TAGS.has(t)))] : [];
  // expire: 0, so the next request regenerates what these tags cover instead of being served the old copy.
  for (const tag of tags) revalidateTag(tag, { expire: 0 });
  return Response.json({ revalidated: tags }, { headers: { "Cache-Control": "no-store" } });
}
