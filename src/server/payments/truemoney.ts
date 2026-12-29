import "server-only";
import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, timingSafeEqual } from "node:crypto";
import { masterKey } from "@/server/game-secret";

/**
 * TrueMoney Wallet's webhook. Each time money comes into a wallet, TrueMoney posts `{"message": "<JWT>"}` to the address
 * staff pasted into the TrueMoney app (one per TrueMoney account, on the back office's bank accounts page). The JWT is
 * signed HS256 with the secret key the app shows once that address is saved; staff paste it into the back office,
 * which keeps it sealed (below). Its payload, as TrueMoney sends it:
 *
 *   {"event_type":"P2P","received_time":"2026-11-14T00:47:48+0700","amount":2000,"sender_mobile":"0928966548",
 *    "message":"","channel":"","sender_name":"ศิริศักดิ์ เขี***","transaction_id":"50060509514253",
 *    "unique_transid":7010534144,"iat":1794592069}
 *
 * The amount is in satang (2000 is ฿20.00). event_type: P2P (wallet to wallet, sender_mobile the sender's wallet),
 * MONEY_LINK, DIRECT_TOPUP or PROMPTPAY_IN. A message without an amount (TrueMoney trying the address) is no money.
 *
 * The member site receives it (app/api/truemoney/[token]) and keeps each transfer as a bank notice (source
 * "truemoney"); the back office credits it to the member who signed up with the phone it came from
 * (services/wallet-notices.ts). Shared verbatim between the back office and the member site (src/server/payments/):
 * change both together.
 */

/** The random part of a TrueMoney account's webhook address. */
export const newWebhookToken = () => randomBytes(18).toString("base64url");
export const isWebhookToken = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{16,64}$/.test(v);
/** The address on the member site, without its host. */
export const webhookPath = (token: string) => `/api/truemoney/${token}`;

/* ---------- the secret key, sealed ---------- */

const IV = 12;
const TAG = 16;

/** Like the payment gateways' keys: AES-256-GCM under a key derived (HKDF) from GAME_SECRET_KEY, bound to the account. */
function key(): Buffer | null {
  const master = masterKey();
  return master ? Buffer.from(hkdfSync("sha256", master, Buffer.alloc(0), "genz/truemoney-webhook/v1", 32)) : null;
}

const aad = (accountId: number) => Buffer.from(`bank-account:${accountId}:webhook_secret`);

export function sealWebhookSecret(accountId: number, plain: string): string {
  const k = key();
  if (!k) throw new Error("GAME_SECRET_KEY is not set (64 hex characters: openssl rand -hex 32)");
  const iv = randomBytes(IV);
  const cipher = createCipheriv("aes-256-gcm", k, iv).setAAD(aad(accountId));
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return `v1.${Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64")}`;
}

/** The secret key, or null when it cannot be read (none stored, no key, another key, another account, or tampered). */
export function openWebhookSecret(accountId: number, sealed: string | null | undefined): string | null {
  const k = key();
  if (!k || !sealed?.startsWith("v1.")) return null;
  try {
    const bytes = Buffer.from(sealed.slice(3), "base64");
    if (bytes.length <= IV + TAG) return null;
    const decipher = createDecipheriv("aes-256-gcm", k, bytes.subarray(0, IV), { authTagLength: TAG })
      .setAAD(aad(accountId))
      .setAuthTag(bytes.subarray(IV, IV + TAG));
    return Buffer.concat([decipher.update(bytes.subarray(IV + TAG)), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

/** What staff may save as the secret key: one word, as the TrueMoney app shows it. */
export const isWebhookSecret = (v: unknown): v is string => typeof v === "string" && /^\S{8,256}$/.test(v);

/* ---------- the message ---------- */

const B64URL = /^[A-Za-z0-9_-]*$/;

/** One part of a JWT as the JSON object it holds, or null. */
function jsonPart(part: string): Record<string, unknown> | null {
  const s = part.replace(/=+$/, "");
  if (!B64URL.test(s)) return null;
  try {
    const v: unknown = JSON.parse(Buffer.from(s, "base64url").toString("utf8"));
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function split(jwt: unknown): { header: Record<string, unknown>; payload: Record<string, unknown>; signed: string; signature: string } | null {
  if (typeof jwt !== "string" || jwt.length > 8192) return null;
  const parts = jwt.trim().split(".");
  if (parts.length !== 3) return null;
  const header = jsonPart(parts[0]);
  const payload = jsonPart(parts[1]);
  return header && payload ? { header, payload, signed: `${parts[0]}.${parts[1]}`, signature: parts[2].replace(/=+$/, "") } : null;
}

/** The payload of a JWT, its signature unchecked: whether the message is one at all, or what it says while no secret key is kept. */
export const jwtPayload = (jwt: unknown): Record<string, unknown> | null => split(jwt)?.payload ?? null;

/** The payload of a JWT signed with `secret` (HS256), or null: not a JWT, another algorithm, or another key. */
export function verifiedPayload(jwt: unknown, secret: string): Record<string, unknown> | null {
  const t = split(jwt);
  if (!t || t.header.alg !== "HS256" || !secret || !B64URL.test(t.signature)) return null;
  const want = createHmac("sha256", secret).update(t.signed).digest();
  const got = Buffer.from(t.signature, "base64url");
  return got.length === want.length && timingSafeEqual(got, want) ? t.payload : null;
}

/** The message's JWT from the request body: JSON `{"message": …}` or a form field `message`; null when there is none. */
export function messageOf(body: string, contentType: string | null): string | null {
  let v: unknown = null;
  if (/application\/x-www-form-urlencoded/i.test(contentType ?? "")) v = new URLSearchParams(body).get("message");
  else {
    try {
      const parsed: unknown = JSON.parse(body);
      v = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>).message : null;
    } catch {
      v = null;
    }
  }
  return typeof v === "string" && v.trim() !== "" ? v.trim() : null;
}

/* ---------- the transfer ---------- */

export type WalletTransfer = {
  /** TrueMoney's transaction id (one made from the transfer's details when it gives none): one notice per transfer */
  txnId: string;
  /** as TrueMoney names it: P2P, MONEY_LINK, DIRECT_TOPUP, PROMPTPAY_IN… */
  type: string;
  /** satang */
  amount: number;
  /** when the wallet received it (epoch ms), or null when it did not say */
  at: number | null;
  /** the sender's mobile number as members sign up with it (0XXXXXXXXX), or null */
  sender: string | null;
  /** the sender's name as TrueMoney shows it, partly hidden ("ศิริศักดิ์ เขี***") */
  senderName: string | null;
  /** what the sender wrote with it */
  note: string | null;
};

const textOf = (v: unknown, max: number) =>
  typeof v === "string" && v.trim() !== "" ? v.trim().slice(0, max) : typeof v === "number" && Number.isSafeInteger(v) ? String(v) : null;

/** "0928966548", "66928966548", "+66 92-896-6548" → "0928966548"; any other number as its digits; null for none. */
export function walletPhone(v: unknown): string | null {
  const digits = typeof v === "string" || typeof v === "number" ? String(v).replace(/\D/g, "") : "";
  if (!digits) return null;
  return digits.length === 11 && digits.startsWith("66") ? `0${digits.slice(2)}` : digits.slice(0, 20);
}

/** "2026-11-14T00:47:48+0700" (also +07:00 or Z; no zone: Bangkok) → epoch ms; null when it is not such a time. */
export function walletTime(v: unknown): number | null {
  const m =
    typeof v === "string" ? /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/.exec(v.trim()) : null;
  if (!m) return null;
  const [y, mo, d, h, mi, s] = m.slice(1, 7).map((x) => Number(x ?? 0));
  let offset = 7 * 60;
  if (m[7] === "Z") offset = 0;
  else if (m[7]) {
    const z = /([+-])(\d{2}):?(\d{2})/.exec(m[7])!;
    offset = (z[1] === "-" ? -1 : 1) * (Number(z[2]) * 60 + Number(z[3]));
  }
  if (mo < 1 || mo > 12 || d < 1 || h > 23 || mi > 59 || s > 59) return null;
  const local = Date.UTC(y, mo - 1, d, h, mi, s);
  return new Date(local).getUTCDate() === d ? local - offset * 60_000 : null;
}

/** The money a payload tells of, or null when it tells of none (TrueMoney trying the address, or no amount). */
export function readTransfer(payload: Record<string, unknown> | null): WalletTransfer | null {
  if (!payload) return null;
  const type = textOf(payload.event_type, 30)?.toUpperCase() ?? null;
  const raw = payload.amount;
  const amount = typeof raw === "number" ? raw : typeof raw === "string" && /^\d+$/.test(raw.trim()) ? Number(raw.trim()) : Number.NaN;
  if (!type || !Number.isSafeInteger(amount) || amount <= 0) return null;
  const sender = walletPhone(payload.sender_mobile);
  const id = textOf(payload.transaction_id, 64) ?? textOf(payload.unique_transid, 64);
  return {
    txnId: id ?? createHash("sha256").update(JSON.stringify([type, payload.received_time ?? null, amount, sender])).digest("hex").slice(0, 24),
    type,
    amount,
    at: walletTime(payload.received_time),
    sender,
    senderName: textOf(payload.sender_name, 120),
    note: textOf(payload.message, 255),
  };
}

/** The notice's own key (bank_notices.line_message_id, 32 characters at most): one notice per transfer and account. */
export function noticeKey(accountId: number, txnId: string): string {
  const plain = `tm:${accountId}:${txnId}`;
  return plain.length <= 32 ? plain : `tm:${accountId}:${createHash("sha256").update(txnId).digest("hex")}`.slice(0, 32);
}
