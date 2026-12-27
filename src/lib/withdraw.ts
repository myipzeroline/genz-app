/**
 * A withdrawal of everything, reckoned the one way for the request (server/finance.ts requestWithdrawal) and the
 * withdraw card. Members type what they withdraw, in whole baht; only a member under a condition with a withdrawal
 * cap (อั้นถอน, server/rules/credit-guard) withdraws everything at once, and what is above the room the cap leaves is
 * cut. Satang throughout. Pure.
 */

/** Withdrawals go out in whole baht, as members type them and staff pay them: the satang under a baht stay in the wallet. */
export const WITHDRAW_STEP = 100;

/** The most of `units` a withdrawal can take: down to a whole baht. */
export const withdrawableUnits = (units: number) => Math.max(0, Math.floor(units / WITHDRAW_STEP) * WITHDRAW_STEP);

/**
 * The least a withdrawal can be, and what "at least" says to members: the minimum set, up to a whole baht, and never
 * under one (a minimum of 0 or of ฿99.50 reads true: ฿1, ฿100).
 */
export const withdrawLeast = (min: number) => Math.ceil(Math.max(min, WITHDRAW_STEP) / WITHDRAW_STEP) * WITHDRAW_STEP;

/** What a withdrawal of everything comes to (withdrawAll). */
export type WithdrawAll = { ok: true; units: number; capped: "max" | "day" | null } | { ok: false; short: "balance" | "day" };

/**
 * A withdrawal of everything: all of the balance in whole baht (what is under a baht stays), at most `max` per
 * withdrawal and what is `left` of a daily limit (null: none), both in whole baht too; `capped` names the one that held
 * it back. Short when that is less than `min` (and than a baht): because of the balance, or of the day's limit.
 */
export function withdrawAll(balance: number, { min, max, left = null }: { min: number; max: number; left?: number | null }): WithdrawAll {
  const least = withdrawLeast(min);
  const all = withdrawableUnits(balance);
  if (all < least) return { ok: false, short: "balance" };
  const each = withdrawableUnits(max);
  const today = left === null ? Infinity : withdrawableUnits(left);
  const units = Math.min(all, each, today);
  if (units < least) return { ok: false, short: today < each ? "day" : "balance" };
  return { ok: true, units, capped: units === all ? null : units === today ? "day" : "max" };
}

/** A withdrawal of everything under a withdrawal cap (withdrawUnderCap): what goes, and what is cut with it. */
export type CappedWithdrawal = { ok: true; units: number; capped: "max" | "day" | null; cut: number } | { ok: false; short: "balance" | "day" | "cap" };

/**
 * A withdrawal of everything while the member's condition carries a withdrawal cap (อั้นถอน): what is above the room
 * the cap leaves is cut, then the usual limits apply to the rest (withdrawAll). `room`: null for no cap. Short "cap"
 * when the cap leaves less than the minimum: then nothing goes and nothing is cut.
 */
export function withdrawUnderCap(balance: number, room: number | null, limits: { min: number; max: number; left?: number | null }): CappedWithdrawal {
  const cut = room === null ? 0 : Math.max(0, balance - Math.max(0, room));
  const take = withdrawAll(balance - cut, limits);
  if (!take.ok) return { ok: false, short: cut > 0 && take.short === "balance" ? "cap" : take.short };
  return { ok: true, units: take.units, capped: take.capped, cut };
}
