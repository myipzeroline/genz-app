import { memberIdFromToken, sessionEndReason } from "@/server/auth";
import { memberState } from "@/server/member";
import { singleFlight } from "@/server/memo";
import { clearSessionCookie, sessionToken } from "@/server/session";

/** Requests for the same member while their state is being read share that read (nothing is kept after). */
const reading = singleFlight<Awaited<ReturnType<typeof memberState>>>();

/**
 * The signed-in member's state for the screens (null for guests). Never cached. A device whose session
 * was ended elsewhere is also told why, once: the dead cookie goes with that answer.
 */
export async function GET() {
  const token = await sessionToken();
  const userId = await memberIdFromToken(token);
  const member = userId ? await reading(userId, () => memberState(userId)) : null;
  const ended = !userId && token ? await sessionEndReason(token) : null;
  if (ended) await clearSessionCookie();
  return Response.json({ member, ended }, { headers: { "cache-control": "no-store" } });
}
