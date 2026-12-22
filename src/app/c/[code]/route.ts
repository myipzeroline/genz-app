import { NextResponse, type NextRequest } from "next/server";
import { CAMPAIGN_CODE, CAMPAIGN_COOKIE } from "@/server/auth";
import { q1, run } from "@/server/db";
import { isPreviewBot } from "@/server/invite-preview";

const BANGKOK = 7 * 3_600_000;

/**
 * A campaign link (/c/FB-DEC), made on the back office's campaigns page for one advert: counts the click for the
 * day (Bangkok), remembers the campaign for 30 days (a later campaign link replaces it) so the sign-up that
 * follows is tagged with it, and opens the home page's sign-up sheet. A chat app fetching the link for its
 * preview is not counted. A link put away, unknown or written wrong just opens the home page.
 */
export async function GET(request: NextRequest, { params }: RouteContext<"/c/[code]">) {
  const { code } = await params;
  const clean = code.trim().toUpperCase();
  const plain = NextResponse.redirect(new URL("/", request.url));
  if (!CAMPAIGN_CODE.test(clean)) return plain;
  // Before the back office's migration 34 made the table there is no campaign to find.
  const campaign = await q1<{ id: number }>("SELECT id FROM campaigns WHERE code = ? AND archived_at IS NULL", clean).catch(() => undefined);
  if (!campaign) return plain;
  if (isPreviewBot(request.headers.get("user-agent"))) return plain;
  const day = new Date(Date.now() + BANGKOK).toISOString().slice(0, 10);
  await run("INSERT INTO campaign_days (campaign_id, day_key, clicks) VALUES (?, ?, 1) ON DUPLICATE KEY UPDATE clicks = clicks + 1", campaign.id, day).catch((error) =>
    console.error("[campaign] click not counted:", error instanceof Error ? error.message : error),
  );
  const res = NextResponse.redirect(new URL("/?join=1", request.url));
  res.cookies.set(CAMPAIGN_COOKIE, clean, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 30 * 86_400 });
  return res;
}
