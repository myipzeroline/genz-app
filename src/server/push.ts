import "server-only";
import { run, tolerateMissingTable } from "@/server/db";

/*
 * Devices where a member turned phone notifications on. The browser gives a push-service address and the keys
 * to encrypt for it; the back office (services/push.ts there) sends through it. Only the browsers' own push
 * services are kept, so nobody can make the back office call an address of their choosing.
 */

/** The same list as the back office's server/push/web-push.ts. */
const PUSH_HOST =
  /^(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/;
const B64URL = /^[A-Za-z0-9_-]+$/;

/** Whether the site can send notifications at all (the back office has the private half of this key). */
export const pushPublicKey = (): string | null => {
  const key = process.env.WEB_PUSH_PUBLIC_KEY?.trim();
  return key && B64URL.test(key) && Buffer.from(key, "base64url").length === 65
    ? key
    : null;
};

export interface DeviceSubscription {
  endpoint: string;
  p256dh: string;
  auth: string;
}

/** A browser's PushSubscription (its toJSON()) as stored, or null when it isn't one. */
export function cleanSubscription(input: unknown): DeviceSubscription | null {
  if (typeof input !== "object" || input === null) return null;
  const v = input as {
    endpoint?: unknown;
    keys?: { p256dh?: unknown; auth?: unknown };
  };
  const endpoint = typeof v.endpoint === "string" ? v.endpoint : "";
  const p256dh = typeof v.keys?.p256dh === "string" ? v.keys.p256dh : "";
  const auth = typeof v.keys?.auth === "string" ? v.keys.auth : "";
  try {
    const u = new URL(endpoint);
    if (
      u.protocol !== "https:" ||
      u.port !== "" ||
      !PUSH_HOST.test(u.hostname) ||
      endpoint.length > 700
    )
      return null;
  } catch {
    return null;
  }
  if (!B64URL.test(p256dh) || !B64URL.test(auth)) return null;
  const point = Buffer.from(p256dh, "base64url");
  if (
    point.length !== 65 ||
    point[0] !== 4 ||
    Buffer.from(auth, "base64url").length !== 16
  )
    return null;
  return { endpoint, p256dh, auth };
}

/** A member's latest devices kept; older ones are forgotten. */
const MAX_DEVICES = 10;

/**
 * Keep the device for this member (a device another member had turned on moves to this one: they turned it on
 * now). False before the back office's migration 24 made the table.
 */
export async function saveDevice(
  userId: number,
  sub: DeviceSubscription,
  locale: string,
  userAgent: string | null,
  now = Date.now(),
): Promise<boolean> {
  return tolerateMissingTable(async () => {
    await run(
      `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, locale, user_agent, failures, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)
       ON DUPLICATE KEY UPDATE user_id = VALUES(user_id), p256dh = VALUES(p256dh), auth = VALUES(auth), locale = VALUES(locale),
         user_agent = VALUES(user_agent), failures = 0, updated_at = VALUES(updated_at)`,
      userId,
      sub.endpoint,
      sub.p256dh,
      sub.auth,
      locale,
      userAgent,
      now,
      now,
    );
    await run(
      `DELETE FROM push_subscriptions WHERE user_id = ? AND id NOT IN
         (SELECT id FROM (SELECT id FROM push_subscriptions WHERE user_id = ? ORDER BY updated_at DESC, id DESC LIMIT ${MAX_DEVICES}) keep)`,
      userId,
      userId,
    );
    return true;
  }, false);
}

/** Forget a device of this member (they turned notifications off, or signed out on it). */
export async function dropDevice(
  userId: number,
  endpoint: string,
): Promise<void> {
  await tolerateMissingTable(
    () =>
      run(
        "DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?",
        userId,
        endpoint.slice(0, 700),
      ),
    undefined,
  );
}
