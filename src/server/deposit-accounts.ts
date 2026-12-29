import "server-only";
import { q, q1 } from "@/server/db";
import { levelOf } from "@/server/levels";
import type { LevelSettings } from "@/server/rules/activities";
import {
  bangkokDayStart,
  COUNTS_TODAY,
  memberGroup,
  readAccountRules,
  type DepositAccount,
  type DepositRules,
  type MemberGroup,
} from "@/server/rules/deposit-accounts";

/**
 * The site's deposit accounts as members are given them, by the rules staff set on the back office's bank
 * accounts page (server/rules/deposit-accounts.ts): the accounts in use in staff's order, what each has taken
 * today, and which group a member is in.
 */

/** auto: transfers to it are credited by themselves, from its bank's LINE notifications (creditsFromLine) */
export type ReceivingAccount = DepositAccount & { bankCode: string; accountNo: string; accountName: string; auto: boolean };

type Row = {
  id: number;
  bank_code: string;
  account_no: string;
  account_name: string;
  show_groups?: unknown;
  show_from?: unknown;
  show_until?: unknown;
  daily_cap?: unknown;
  notify_source?: unknown;
  notify_mid?: unknown;
  auto_credit?: unknown;
};

/**
 * Whether the back office credits a transfer to this account by itself: it reads the account's bank's LINE notifications
 * (notify_source and notify_mid, its migration 19) and staff have not switched automatic credit off (auto_credit, its
 * migration 29; a row from before that credits, as the back office's bank-notices does). Else staff check each one.
 */
export const creditsFromLine = (row: { notify_source?: unknown; notify_mid?: unknown; auto_credit?: unknown }) =>
  row.notify_source != null && row.notify_mid != null && Number(row.auto_credit ?? 1) === 1;

/** The deposit accounts in use, in staff's order. All columns: the rule columns (the back office's migration 32) may not be there yet. */
export async function receivingAccounts(): Promise<ReceivingAccount[]> {
  const rows = await q<Row>("SELECT * FROM bank_accounts WHERE kind = 'deposit' AND active = 1 AND archived_at IS NULL ORDER BY sort, id");
  return rows.map((r) => ({
    id: Number(r.id),
    active: true,
    rules: readAccountRules(r),
    bankCode: r.bank_code,
    accountNo: r.account_no,
    accountName: r.account_name,
    auto: creditsFromLine(r),
  }));
}

/** What these accounts have taken today (Bangkok), as their daily cap counts it (COUNTS_TODAY), in satang. */
export async function takenToday(ids: number[], now: number): Promise<Map<number, number>> {
  if (ids.length === 0) return new Map();
  const rows = await q<{ id: number; used: number | string | null }>(
    `SELECT bank_account_id AS id, SUM(amount) AS used FROM deposits
     WHERE bank_account_id IN (?) AND created_at >= ? AND ${COUNTS_TODAY} GROUP BY bank_account_id`,
    ids,
    bangkokDayStart(now),
    now,
  );
  return new Map(rows.map((r) => [Number(r.id), Number(r.used ?? 0)]));
}

/** The member's group: new, VIP, regular or general (memberGroup). The VIP level is read only for members who are not new. */
export async function memberGroupOf(userId: number, rules: DepositRules, levels: LevelSettings, now: number): Promise<MemberGroup> {
  const since = now - rules.regularDays * 24 * 60 * 60_000;
  const row = await q1<{ created_at: number; credited: number | string; recent: number | string | null }>(
    `SELECT u.created_at, COUNT(d.id) AS credited, SUM(COALESCE(d.reviewed_at, d.created_at) >= ?) AS recent
     FROM users u LEFT JOIN deposits d ON d.user_id = u.id AND d.status = 'approved'
     WHERE u.id = ? GROUP BY u.id, u.created_at`,
    since,
    userId,
  );
  if (!row) return "new";
  const facts = { signedUpAt: Number(row.created_at), credited: Number(row.credited), creditedRecently: Number(row.recent ?? 0), level: null };
  if (memberGroup(facts, rules, now) === "new") return "new";
  const level = await levelOf(userId, levels);
  return memberGroup({ ...facts, level: level?.index ?? null }, rules, now);
}
