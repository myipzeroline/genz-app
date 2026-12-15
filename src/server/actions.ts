"use server";

import { cookies } from "next/headers";
import { authLog, changePassword, checkLogin, createSession, REF_COOKIE, registerMember, revokeSession } from "@/server/auth";
import { checkIn, claimMission, redeemItem, spinWheel } from "@/server/activities";
import { cancelDeposit, claimReward, confirmDeposit, createDeposit, intoGame, redeemVoucher, requestWithdrawal, setBankAccount, attachSlip } from "@/server/finance";
import { ensureGameAccount, gameLoginOf, repairGameAccount } from "@/server/game-accounts";
import { launchUrl } from "@/server/kickoff";
import { getLobby, getProviderGames, searchLobby, type FoundGame, type LobbyGame, type LobbyProvider } from "@/server/lobby";
import { BLOCKED_MESSAGE, memberBlocked } from "@/server/blocklist";
import { forgetLive, memberHistory, memberState, reviewWait, type HistoryRow, type MemberState } from "@/server/member";
import { limitLocal, limitShared } from "@/server/ratelimit";
import { clientInfo } from "@/server/request";
import { clearSessionCookie, currentMemberId, sessionToken, setSessionCookie } from "@/server/session";
import { getSettings } from "@/server/settings";
import { saveSlip } from "@/server/uploads";
import { q1 } from "@/server/db";
import { cancelGatewayDeposit, createGatewayDeposit, depositStatus } from "@/server/gateway-deposits";
import { isLocale } from "@/i18n/config";
import { cleanSubscription, dropDevice, pushPublicKey, saveDevice } from "@/server/push";
import { SITE } from "@/lib/site";

/**
 * Everything the member site's screens do. Messages are Thai source text with their values; the
 * screen translates them (src/i18n). Every money result carries the member's fresh state.
 * A "use server" file may export only async functions (and types): constants live elsewhere.
 */

export type Result<T = undefined> =
  | ({ ok: true; message?: string; vars?: Record<string, string | number>; member?: MemberState | null } & ([T] extends [undefined] ? { data?: undefined } : { data: T }))
  | { ok: false; message: string; vars?: Record<string, string | number>; login?: boolean; field?: string };

/** A refusal; `field` names the form field it is about, so the screen can show it there too. */
const no = (message: string, vars?: Record<string, string | number>, field?: string): { ok: false; message: string; vars?: Record<string, string | number>; field?: string } => ({
  ok: false,
  message,
  vars,
  field,
});
const signInFirst = { ok: false as const, message: "กรุณาเข้าสู่ระบบก่อน", login: true };

const PHONE = /^0[689]\d{8}$/;

const minutes = (ms: number) => Math.max(1, Math.ceil(ms / 60_000));

/** The member's state after an action, with the game balance read fresh. */
async function fresh(userId: number) {
  return memberState(userId, { fresh: true });
}

async function member(): Promise<number | null> {
  return currentMemberId();
}

/* ---------- sign-up, sign-in, sign-out ---------- */

/** Sign in on this device and make sure there is a game account (a Kickoff hiccup must not block signing in). */
async function signIn(userId: number, ip: string | null, userAgent: string | null) {
  const session = await createSession(userId, { ip, userAgent });
  await setSessionCookie(session.token, session.expiresAt);
  const account = await ensureGameAccount(userId).catch(() => ({ ok: false as const }));
  if (account.ok) await intoGame(userId, ip);
}

export async function registerAction(input: { phone: string; password: string; referral?: string; adult: boolean }): Promise<Result> {
  const phone = String(input?.phone ?? "").replace(/\D/g, "");
  const password = String(input?.password ?? "");
  if (!PHONE.test(phone)) return no("เบอร์มือถือต้องมี 10 หลัก ขึ้นต้นด้วย 06, 08 หรือ 09", undefined, "phone");
  if (password.length < 8 || password.length > 64) return no("รหัสผ่านต้องมี 8 ถึง 64 ตัวอักษร", undefined, "password");
  if (!input?.adult) return no("ยืนยันว่าคุณอายุ 18 ปีขึ้นไปก่อนสมัคร", undefined, "adult");
  const { site } = await getSettings();
  if (!site.registrationOpen) return no("ปิดรับสมัครสมาชิกชั่วคราว กรุณาติดต่อแอดมิน");
  const client = await clientInfo();
  const limit = await limitShared(`register:${client.ip ?? "unknown"}`, 5, 60 * 60_000);
  if (!limit.ok) return no("สมัครบ่อยเกินไป ลองใหม่ในอีก {n} นาที", { n: minutes(limit.retryAfterMs) });
  const typed = String(input?.referral ?? "").trim().toUpperCase().slice(0, 12);
  // A code the member typed must exist (one from a referral link that no longer does is simply dropped).
  if (typed && !(await q1("SELECT 1 FROM users WHERE ref_code = ? AND role = 'member' AND status = 'active'", typed))) {
    return no("ไม่พบรหัสผู้แนะนำนี้ ตรวจสอบอีกครั้ง หรือเว้นว่างไว้", undefined, "referral");
  }
  const referral = typed || (await cookies()).get(REF_COOKIE)?.value || null;
  const r = await registerMember({ phone, password, refCode: referral });
  if (!r.ok) {
    return r.error === "phoneTaken"
      ? no("เบอร์นี้สมัครแล้ว กรุณาเข้าสู่ระบบ", undefined, "phone")
      : no("ไม่สามารถสมัครด้วยเบอร์นี้ได้ กรุณาติดต่อแอดมิน");
  }
  await authLog("register", r.userId, phone, client);
  await signIn(r.userId, client.ip, client.userAgent);
  (await cookies()).delete(REF_COOKIE);
  return { ok: true, message: "สมัครสมาชิกสำเร็จ", member: await fresh(r.userId) };
}

export async function loginAction(input: { phone: string; password: string }): Promise<Result> {
  const phone = String(input?.phone ?? "").replace(/\D/g, "");
  const password = String(input?.password ?? "");
  if (!PHONE.test(phone)) return no("เบอร์มือถือต้องมี 10 หลัก ขึ้นต้นด้วย 06, 08 หรือ 09", undefined, "phone");
  if (!password) return no("กรอกรหัสผ่าน", undefined, "password");
  const client = await clientInfo();
  const r = await checkLogin(phone, password, client);
  if (!r.ok) {
    if (r.error === "locked") return no("ใส่รหัสผิดหลายครั้ง ลองใหม่ในอีก {n} นาที", { n: r.minutes });
    if (r.error === "suspended") return no("บัญชีนี้ถูกระงับ กรุณาติดต่อแอดมิน");
    if (r.error === "blocked") return no("บัญชีนี้ใช้งานไม่ได้ กรุณาติดต่อแอดมิน");
    if (r.left === 0) return no("ใส่รหัสผิดหลายครั้ง ลองใหม่ในอีก {n} นาที", { n: 15 }, "password");
    return no("เบอร์มือถือหรือรหัสผ่านไม่ถูกต้อง เหลือโอกาสอีก {n} ครั้ง", { n: r.left }, "password");
  }
  await authLog("login", r.userId, phone, client);
  await signIn(r.userId, client.ip, client.userAgent);
  return { ok: true, message: "เข้าสู่ระบบสำเร็จ", member: await fresh(r.userId) };
}

export async function logoutAction(input: { pushEndpoint?: string } = {}): Promise<Result> {
  const token = await sessionToken();
  const userId = await member();
  // Notifications stop on a device the member signed out of: the next person on it gets none of theirs.
  if (userId && typeof input.pushEndpoint === "string" && input.pushEndpoint) await dropDevice(userId, input.pushEndpoint);
  if (token) await revokeSession(token);
  await clearSessionCookie();
  if (userId) await authLog("logout", userId, null, await clientInfo());
  return { ok: true, member: null };
}

/* ---------- phone notifications ---------- */

/** Turn notifications on for this device: the browser's subscription is kept for the signed-in member. */
export async function savePushAction(input: { subscription: unknown; locale: string }): Promise<Result> {
  const userId = await member();
  if (!userId) return signInFirst;
  if (!pushPublicKey()) return no("ยังเปิดแจ้งเตือนไม่ได้ในตอนนี้");
  if (!limitLocal(`push:${userId}`, 20, 60 * 60_000).ok) return no("ลองบ่อยเกินไป รอสักครู่");
  const sub = cleanSubscription(input.subscription);
  if (!sub) return no("เปิดแจ้งเตือนไม่สำเร็จ ลองใหม่อีกครั้ง");
  const saved = await saveDevice(userId, sub, isLocale(input.locale) ? input.locale : "th", (await clientInfo()).userAgent);
  return saved ? { ok: true, message: "เปิดแจ้งเตือนแล้ว" } : no("ยังเปิดแจ้งเตือนไม่ได้ในตอนนี้");
}

/** Turn notifications off for this device. */
export async function dropPushAction(endpoint: string): Promise<Result> {
  const userId = await member();
  if (userId && typeof endpoint === "string") await dropDevice(userId, endpoint);
  return { ok: true, message: "ปิดแจ้งเตือนแล้ว" };
}

export async function changePasswordAction(input: { current: string; next: string }): Promise<Result> {
  const userId = await member();
  if (!userId) return signInFirst;
  const next = String(input?.next ?? "");
  if (next.length < 8 || next.length > 64) return no("รหัสผ่านต้องมี 8 ถึง 64 ตัวอักษร");
  if (!limitLocal(`pw:${userId}`, 5, 10 * 60_000).ok) return no("ลองบ่อยเกินไป รอสักครู่");
  const r = await changePassword(userId, String(input?.current ?? ""), next);
  if (!r.ok) return no(r.error === "current" ? "รหัสผ่านปัจจุบันไม่ถูกต้อง" : "รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสเดิม");
  await authLog("password_changed", userId, null, await clientInfo());
  return { ok: true, message: "เปลี่ยนรหัสผ่านแล้ว" };
}

/* ---------- the game lobby ---------- */

/** One provider's games, for the lobby's game sheet (guests browse too). */
export async function lobbyGamesAction(lobbyId: number): Promise<Result<{ games: LobbyGame[] }>> {
  const id = Number(lobbyId);
  if (!Number.isInteger(id) || id <= 0) return no("ไม่พบค่ายนี้");
  return { ok: true, data: { games: await getProviderGames(id) } };
}

/** Providers and games matching what was typed in the lobby's search (guests too). */
export async function searchGamesAction(text: string): Promise<Result<{ providers: LobbyProvider[]; games: FoundGame[] }>> {
  const client = await clientInfo();
  if (!limitLocal(`lobby-search:${client.ip ?? "unknown"}`, 120, 60_000).ok) return no("ค้นหาบ่อยเกินไป รอสักครู่");
  return { ok: true, data: await searchLobby(String(text ?? "").slice(0, 60)) };
}

/**
 * Open a game. Money waiting in the website wallet goes into the game first; then the member's Kickoff
 * player signs in to Kickoff's lobby and Kickoff answers with the game's address, which the browser
 * opens. Only providers members can see, not under maintenance, and only games they list.
 */
export async function launchGameAction(input: { lobbyId: number; gameCode?: string }): Promise<Result<{ url: string }>> {
  const userId = await member();
  if (!userId) return signInFirst;
  if (!limitLocal(`launch:${userId}`, 20, 60_000).ok) return no("กดเข้าเล่นถี่เกินไป รอสักครู่แล้วลองใหม่");
  const lobbyId = Number(input?.lobbyId);
  const code = String(input?.gameCode ?? "")
    .trim()
    .slice(0, 80);
  const provider = (await getLobby()).find((p) => p.id === lobbyId);
  if (!provider) return no("ไม่พบค่ายนี้");
  if (provider.maintenance) return no("ค่ายนี้ปิดปรับปรุงชั่วคราว ลองค่ายอื่นก่อนนะ");
  if (provider.hasGames && !(await getProviderGames(lobbyId)).some((g) => g.code === code)) return no("ไม่พบเกมนี้");
  const user = await q1<{ status: string }>("SELECT status FROM users WHERE id = ?", userId);
  if (user?.status !== "active") return no("บัญชีนี้ยังเข้าเล่นไม่ได้ในตอนนี้ กรุณาติดต่อแอดมิน");
  if (await memberBlocked(userId)) return no(BLOCKED_MESSAGE);
  const account = await ensureGameAccount(userId);
  if (!account.ok) return no("เข้าเล่นไม่ได้ในตอนนี้ กรุณาลองใหม่อีกครั้ง");
  const client = await clientInfo();
  // Money waiting in the website wallet goes in first; a hiccup there still opens the game.
  await intoGame(userId, client.ip);
  forgetLive(account.account.username);
  const args = {
    lobbyId,
    gameCode: provider.hasGames ? code : "",
    mobile: /Mobi|Android|iPhone|iPad/i.test(client.userAgent ?? ""),
    ip: client.ip ?? "127.0.0.1",
    homePage: SITE.url,
  };
  for (let attempt = 0; attempt < 2; attempt++) {
    const login = await gameLoginOf(userId);
    if (!login) break;
    try {
      return { ok: true, data: { url: await launchUrl(login, args) } };
    } catch (error) {
      console.error("[launch]", error instanceof Error ? error.message : error);
      // Kickoff refusing the player: its registration may never have finished. Repaired once.
      if (attempt > 0 || !(await repairGameAccount(userId).catch(() => false))) break;
    }
  }
  return no("เข้าเล่นไม่ได้ในตอนนี้ กรุณาลองใหม่อีกครั้ง");
}

/* ---------- money ---------- */

export async function setBankAction(input: { bankCode: string; account: string; name: string }): Promise<Result> {
  const userId = await member();
  if (!userId) return signInFirst;
  const r = await setBankAccount(userId, input ?? { bankCode: "", account: "", name: "" });
  if (!r.ok) return r;
  return { ok: true, message: "บันทึกบัญชีรับเงินแล้ว", member: await fresh(userId) };
}

export async function createDepositAction(input: { amount: number; promotionId?: number | null }): Promise<Result> {
  const userId = await member();
  if (!userId) return signInFirst;
  const limit = await limitShared(`deposit:${userId}`, 10, 10 * 60_000);
  if (!limit.ok) return no("สร้างรายการฝากบ่อยเกินไป ลองใหม่ในอีก {n} นาที", { n: minutes(limit.retryAfterMs) });
  const promotionId = Number.isInteger(input?.promotionId) && Number(input.promotionId) > 0 ? Number(input.promotionId) : null;
  const r = await createDeposit(userId, Math.round(Number(input?.amount) * 100), promotionId);
  if (!r.ok) return r;
  return { ok: true, member: await memberState(userId) };
}

export async function uploadSlipAction(form: FormData): Promise<Result> {
  const userId = await member();
  if (!userId) return signInFirst;
  if (!limitLocal(`slip:${userId}`, 10, 10 * 60_000).ok) return no("อัปโหลดถี่เกินไป รอสักครู่");
  const depositId = Number(form.get("depositId"));
  const file = form.get("slip");
  const saved = await saveSlip(file instanceof File ? file : null, userId);
  if (!saved.ok) {
    const why = { empty: "เลือกรูปสลิปก่อน", tooBig: "ไฟล์รูปต้องไม่เกิน 8 MB", type: "รองรับเฉพาะไฟล์ PNG JPG และ WEBP", corrupt: "อ่านรูปนี้ไม่ได้ ลองถ่ายหรือบันทึกรูปใหม่" }[saved.error];
    return no(why);
  }
  const r = await attachSlip(userId, depositId, saved.name);
  if (!r.ok) return r;
  return { ok: true, message: "แนบสลิปแล้ว", member: await memberState(userId) };
}

export async function confirmDepositAction(depositId: number): Promise<Result> {
  const userId = await member();
  if (!userId) return signInFirst;
  const r = await confirmDeposit(userId, Number(depositId));
  if (!r.ok) return r;
  return { ok: true, message: "แจ้งโอนแล้ว รอเจ้าหน้าที่ตรวจสอบ เครดิตจะเข้าอัตโนมัติเมื่ออนุมัติ", member: await memberState(userId) };
}

export async function cancelDepositAction(depositId: number): Promise<Result> {
  const userId = await member();
  if (!userId) return signInFirst;
  // A QR deposit is cancelled at the payment gateway too; anything else the bank-transfer way.
  const gateway = await cancelGatewayDeposit(userId, Number(depositId));
  if (gateway === null) await cancelDeposit(userId, Number(depositId));
  else if (!gateway.ok) return gateway;
  return { ok: true, message: "ยกเลิกรายการฝากแล้ว", member: await memberState(userId) };
}

/** Where the payment gateway sends the member back to: the wallet's deposit tab, in their language (https only). */
function walletReturnUrl(lang: unknown): string | null {
  const base = SITE.url.replace(/\/+$/, "");
  if (!base.startsWith("https://")) return null;
  const prefix = isLocale(lang) && lang !== "th" ? `/${lang}` : "";
  return `${base}${prefix}/wallet#deposit`;
}

/** Start a QR deposit (or carry on with the open one) and get the payment gateway's page to send the member to. */
export async function createGatewayDepositAction(input: { amount: number; promotionId?: number | null; lang?: string; accepted: boolean }): Promise<Result<{ payUrl: string }>> {
  const userId = await member();
  if (!userId) return signInFirst;
  // The gateway credits nothing paid against its conditions (other account, other amount, late, repeated):
  // no QR deposit is made until the member has accepted them.
  if (input?.accepted !== true) return no("อ่านและยอมรับเงื่อนไขการฝากผ่าน QR ก่อน");
  const limit = await limitShared(`gateway-deposit:${userId}`, 8, 60_000);
  if (!limit.ok) return no("ทำรายการถี่เกินไป รอสักครู่แล้วลองใหม่");
  const promotionId = Number.isInteger(input?.promotionId) && Number(input.promotionId) > 0 ? Number(input.promotionId) : null;
  const r = await createGatewayDeposit(userId, Math.round(Number(input?.amount) * 100), promotionId, walletReturnUrl(input?.lang));
  if (!r.ok) return r;
  return { ok: true, data: { payUrl: r.payUrl }, member: await memberState(userId) };
}

/** While the member waits for staff: what still waits (see reviewWait), so the screen reloads only on a change. */
export async function reviewWaitAction(): Promise<Result<{ withdrawalsPending: number; depositStatus: string | null }>> {
  const userId = await member();
  if (!userId) return signInFirst;
  if (!limitLocal(`review-wait:${userId}`, 12, 60_000).ok) return no("ทำรายการถี่เกินไป รอสักครู่แล้วลองใหม่");
  return { ok: true, data: await reviewWait(userId) };
}

/** The status of one of the member's deposits, for following a QR payment. */
export async function depositStatusAction(depositId: number): Promise<Result<{ status: string }>> {
  const userId = await member();
  if (!userId) return signInFirst;
  if (!limitLocal(`deposit-status:${userId}`, 40, 60_000).ok) return no("ทำรายการถี่เกินไป รอสักครู่แล้วลองใหม่");
  const status = await depositStatus(userId, Number(depositId));
  return status ? { ok: true, data: { status } } : no("ไม่พบรายการฝาก");
}

export async function withdrawAction(input: { amount: number }): Promise<Result> {
  const userId = await member();
  if (!userId) return signInFirst;
  const limit = await limitShared(`withdraw:${userId}`, 6, 10 * 60_000);
  if (!limit.ok) return no("ส่งคำขอถี่เกินไป ลองใหม่ในอีก {n} นาที", { n: minutes(limit.retryAfterMs) });
  const client = await clientInfo();
  const r = await requestWithdrawal(userId, Math.round(Number(input?.amount) * 100), client.ip);
  const account = await q1<{ username: string }>("SELECT username FROM game_accounts WHERE user_id = ?", userId);
  if (account) forgetLive(account.username);
  if (!r.ok) return r;
  return { ok: true, message: "ส่งคำขอถอน ฿{amount} แล้ว รอเจ้าหน้าที่โอนเข้าบัญชีของคุณ", vars: { amount: Number(input.amount).toLocaleString("en-US") }, member: await fresh(userId) };
}

export async function claimAction(from: "cashback" | "affiliate"): Promise<Result> {
  const userId = await member();
  if (!userId) return signInFirst;
  if (from !== "cashback" && from !== "affiliate") return no("ไม่พบรายการนี้");
  const r = await claimReward(userId, from);
  if (!r.ok) return r;
  await intoGame(userId, (await clientInfo()).ip);
  return {
    ok: true,
    message: from === "cashback" ? "รับยอดเงินคืน ฿{amount} เป็นเครดิตแล้ว" : "รับค่าแนะนำ ฿{amount} เป็นเครดิตแล้ว",
    vars: { amount: (r.amount / 100).toLocaleString("en-US", { maximumFractionDigits: 2 }) },
    member: await fresh(userId),
  };
}

export async function voucherAction(code: string): Promise<Result> {
  const userId = await member();
  if (!userId) return signInFirst;
  const limit = await limitShared(`voucher:${userId}`, 8, 10 * 60_000);
  if (!limit.ok) return no("กรอกคูปองบ่อยเกินไป ลองใหม่ในอีก {n} นาที", { n: minutes(limit.retryAfterMs) });
  const r = await redeemVoucher(userId, String(code ?? "").slice(0, 30));
  if (!r.ok) return r;
  await intoGame(userId, (await clientInfo()).ip);
  return { ok: true, message: "ใช้คูปองแล้ว รับเครดิต ฿{amount}", vars: { amount: (r.amount / 100).toLocaleString("en-US", { maximumFractionDigits: 2 }) }, member: await fresh(userId) };
}

export async function historyAction(): Promise<Result<{ rows: HistoryRow[] }>> {
  const userId = await member();
  if (!userId) return signInFirst;
  return { ok: true, data: { rows: await memberHistory(userId, 40) } };
}

/* ---------- activities ---------- */

export async function spinAction(): Promise<Result<{ slot: number; prize: number; spinsLeft: number | null }>> {
  const userId = await member();
  if (!userId) return signInFirst;
  if (!limitLocal(`spin:${userId}`, 10, 10_000).ok) return no("หมุนถี่เกินไป รอสักครู่");
  const r = await spinWheel(userId);
  if (!r.ok) return r;
  if (r.prize > 0) await intoGame(userId, (await clientInfo()).ip);
  return { ok: true, data: { slot: r.slot, prize: r.prize, spinsLeft: r.spinsLeft }, member: await fresh(userId) };
}

export async function checkinAction(): Promise<Result<{ day: number; points: number }>> {
  const userId = await member();
  if (!userId) return signInFirst;
  if (!limitLocal(`checkin:${userId}`, 10, 10_000).ok) return no("ลองบ่อยเกินไป รอสักครู่");
  const r = await checkIn(userId);
  if (!r.ok) return r;
  return { ok: true, data: { day: r.day, points: r.points }, member: await memberState(userId) };
}

export async function claimMissionAction(missionId: string): Promise<Result<{ points: number }>> {
  const userId = await member();
  if (!userId) return signInFirst;
  if (!limitLocal(`mission:${userId}`, 10, 10_000).ok) return no("ลองบ่อยเกินไป รอสักครู่");
  const r = await claimMission(userId, String(missionId ?? ""));
  if (!r.ok) return r;
  return { ok: true, data: { points: r.points }, member: await memberState(userId) };
}

export async function redeemAction(itemId: string): Promise<Result<{ credit: number }>> {
  const userId = await member();
  if (!userId) return signInFirst;
  if (!limitLocal(`redeem:${userId}`, 10, 10_000).ok) return no("ลองบ่อยเกินไป รอสักครู่");
  const r = await redeemItem(userId, String(itemId ?? ""));
  if (!r.ok) return r;
  await intoGame(userId, (await clientInfo()).ip);
  return { ok: true, data: { credit: r.credit }, member: await fresh(userId) };
}
