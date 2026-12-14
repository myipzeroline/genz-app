import "server-only";
import { cookies } from "next/headers";
import { memberIdFromToken, SESSION_COOKIE } from "@/server/auth";

/** The signed-in member's id, or null. Reads cookies: call from actions, route handlers or dynamic pages. */
export async function currentMemberId(): Promise<number | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return memberIdFromToken(token);
}

export async function sessionToken(): Promise<string | undefined> {
  return (await cookies()).get(SESSION_COOKIE)?.value;
}

export async function setSessionCookie(token: string, expiresAt: number) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: new Date(expiresAt),
  });
}

export async function clearSessionCookie() {
  (await cookies()).set(SESSION_COOKIE, "", { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", expires: new Date(0) });
}
