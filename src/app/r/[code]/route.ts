import { NextResponse, type NextRequest } from "next/server";
import { REF_COOKIE } from "@/server/auth";
import { q1, run } from "@/server/db";
import { invitePreviewPage, isPreviewBot } from "@/server/invite-preview";

/**
 * A referral link (/r/ABC123): remembers the code for 30 days so the sign-up that follows links the
 * new member under the referrer, counts the click, and opens the home page's sign-up sheet. A chat app
 * fetching the link for its preview gets the invitation and the invite card instead (not counted).
 */
export async function GET(request: NextRequest, { params }: RouteContext<"/r/[code]">) {
  const { code } = await params;
  const clean = code.trim().toUpperCase();
  const home = new URL("/?join=1", request.url);
  if (!/^[A-Z0-9]{4,12}$/.test(clean)) return NextResponse.redirect(home);
  const user = await q1<{ id: number }>("SELECT id FROM users WHERE ref_code = ? AND role = 'member' AND status = 'active'", clean).catch(() => undefined);
  if (user && isPreviewBot(request.headers.get("user-agent"))) {
    const html = await invitePreviewPage(clean, request.headers.get("accept-language"));
    return new NextResponse(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=600" } });
  }
  // The code stays in the address too: a visitor sent on to another browser leaves the cookie behind.
  if (user) home.searchParams.set("ref", clean);
  const res = NextResponse.redirect(home);
  if (user) {
    await run("INSERT INTO ref_clicks (user_id, at) VALUES (?, ?)", user.id, Date.now()).catch(() => undefined);
    res.cookies.set(REF_COOKIE, clean, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 30 * 86_400 });
  }
  return res;
}
