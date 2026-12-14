import { q1 } from "@/server/db";

const NAME = /^[a-z0-9-]{1,40}\.(png|jpg|webp)$/;

/**
 * Public pictures staff upload in the back office (logo, banners, game covers, promotions) while no
 * image CDN is set up. Only kind 'banner': transfer slips are never served here.
 */
export async function GET(_request: Request, { params }: RouteContext<"/media/[name]">) {
  const { name } = await params;
  if (!NAME.test(name)) return new Response("Not found", { status: 404 });
  const file = await q1<{ bytes: Buffer; mime: string }>("SELECT bytes, mime FROM media WHERE name = ? AND kind = 'banner'", name).catch(() => undefined);
  if (!file) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(file.bytes), {
    headers: { "content-type": file.mime, "cache-control": "public, max-age=86400, immutable", "x-content-type-options": "nosniff" },
  });
}
