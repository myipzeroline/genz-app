import "server-only";
import { q, q1, tolerateMissingColumn, tolerateMissingTable } from "@/server/db";
import { isKickoffError, playerInfo } from "@/server/kickoff";
import { checkinDay, checkinMissing, checkinSince, liveMissions, tournamentWeek } from "@/server/rules/activities";
import { maskAccount } from "@/server/rules/banks";
import { dayKey, dayStartMs } from "@/server/rules/time";
import { getSettings } from "@/server/settings";
import { pointsOf } from "@/server/points";
import { levelOf } from "@/server/levels";
import { depositOptions, gatewayLogoOf, type DepositOptions } from "@/server/gateway-deposits";
import { memberNumbersQuery } from "@/server/member-numbers";
import { singleFlight } from "@/server/memo";

/** What the member's screens show, in satang unless named otherwise. Sent to the browser as JSON. */
export interface MemberState {
  id: number;
  phone: string;
  name: string;
  /** website wallet: money on its way into the game (normally 0) */
  siteBalance: number;
  /** the member's Kickoff credit (1 credit = ฿1); null when Kickoff could not be asked (or there is no account yet) */
  gameBalance: number | null;
  cashback: number;
  affiliate: number;
  turnoverRequired: number;
  points: number;
  refCode: string;
  invited: number;
  /** referral commission credited this calendar month */
  commissionMonth: number;
  /** all bets ever, from Kickoff's reports */
  totalBets: number;
  /** VIP level: index into SiteInfo.levels.tiers; null while levels are switched off */
  level: number | null;
  /** the member has a Kickoff player (its name and password never leave the server) */
  game: { active: boolean } | null;
  bank: { code: string; account: string; name: string } | null;
  checkin: { claimedToday: boolean; day: number; streak: number; missing: number };
  wheel: { spinsToday: number };
  shop: { mineToday: number; deposited: number };
  pendingDeposit: {
    id: number;
    amount: number;
    expiresAt: number;
    status: "awaiting" | "pending";
    hasSlip: boolean;
    bank: { bank: string; account: string; name: string } | null;
    /** "gateway": paid on the payment gateway's page (payUrl), credited automatically */
    method: "bank" | "gateway";
    payUrl: string | null;
    /** the gateway's logo (gateway deposits) */
    logo: string | null;
    /** a bank transfer credited by itself from the bank's LINE notification (the exact amount is enough, no slip) */
    auto: boolean;
  } | null;
  /** how this member can deposit now */
  depositOptions: DepositOptions;
  /** while turnover is owed: the latest bonuses with play conditions (what it comes from) */
  turnoverFrom: { kind: string; note: string | null; amount: number; at: number }[];
  /** withdrawals waiting for staff or a payment gateway */
  withdrawalsPending: number;
  /** deposits and withdrawals staff decided in the last 3 days (the screen tells the member once) */
  recentReviews: { id: string; kind: "deposit" | "withdraw"; status: string; amount: number; note: string | null; at: number }[];
  withdrawalsToday: number;
  /** daily missions today: what the missions measure, and the ids already claimed */
  missions: { deposited: number; bets: number; claimed: string[] };
  /** the weekly tournament: the member's wagers this week */
  tournament: { bets: number };
  /** when the member's last deposit was credited (null: never), for the promotions for members coming back */
  lastDepositAt: number | null;
}

/** `good`: the last balance Kickoff gave, which stands in for a while when it cannot answer. */
type Live = { at: number; value: { balance: number } | null; good?: { at: number; balance: number } };
const live = ((globalThis as unknown as { __pussymobiLive?: Map<string, Live> }).__pussymobiLive ??= new Map());

const askingKickoff = singleFlight<Live["value"]>();

/** A balance read gives up after this; the member's screens show everything else meanwhile. */
const READ_TIMEOUT_MS = 5_000;
/** After Kickoff did not answer at all, balances are not asked for this long: pages stay quick and Kickoff gets a rest. */
const QUIET_MS = 15_000;
/** A balance Kickoff gave this recently is shown while it cannot answer. */
const STANDS_IN_MS = 60_000;
let kickoffQuietUntil = 0;

const lastGood = (hit: Live | undefined, now: number) => (hit?.good && now - hit.good.at < STANDS_IN_MS ? { balance: hit.good.balance } : null);

/**
 * The game balance, cached a few seconds so quick page changes do not each ask Kickoff; requests arriving
 * while Kickoff is being asked for the same account wait for that answer instead of asking again. While
 * Kickoff does not answer, the balance it gave in the last minute stands in (never right after a money
 * move: `fresh` asks Kickoff whatever happened before, and shows nothing rather than an old balance).
 */
export async function liveGame(username: string, fresh = false) {
  const hit = live.get(username);
  const now = Date.now();
  if (!fresh && hit && now - hit.at < 5_000) return hit.value;
  if (!fresh && now < kickoffQuietUntil) return lastGood(hit, now);
  // A read after a money move never shares an ordinary read's answer (which may be the stand-in).
  return askingKickoff(fresh ? `${username}|fresh` : username, async () => {
    let value: Live["value"];
    let good = live.get(username)?.good;
    try {
      const u = await playerInfo(username, { timeoutMs: READ_TIMEOUT_MS });
      value = u ? { balance: u.balance } : null;
      good = u ? { at: Date.now(), balance: u.balance } : undefined;
    } catch (error) {
      // No answer at all (a refusal is an answer): give Kickoff a rest before anyone asks again.
      if (isKickoffError(error) && (error.kind === "timeout" || error.kind === "network" || (error.kind === "http" && (error.status ?? 0) >= 500))) {
        kickoffQuietUntil = Date.now() + QUIET_MS;
      }
      value = fresh ? null : lastGood(live.get(username), Date.now());
    }
    live.set(username, { at: Date.now(), value, good });
    if (live.size > 20_000) live.clear();
    return value;
  });
}

export const forgetLive = (username: string) => void live.delete(username);

type PendingRow = {
  id: number;
  amount: number;
  expires_at: number;
  status: "awaiting" | "pending";
  slip: string | null;
  to_bank: string | null;
  method?: string;
  pay_url?: string | null;
  gateway_id?: number | null;
  bank_account_id?: number | null;
};

/** Whether the account a bank deposit goes to is credited automatically from its bank's LINE notifications (migration 19). */
const autoMatched = (accountId: number | null | undefined) =>
  accountId
    ? tolerateMissingColumn(
        async () => !!(await q1("SELECT 1 FROM bank_accounts WHERE id = ? AND notify_source IS NOT NULL AND notify_mid IS NOT NULL AND archived_at IS NULL", accountId)),
        false,
      )
    : Promise.resolve(false);

/** The member's open deposit; before the back office's migration 17 there are no gateway columns to read. */
function pendingOf(userId: number) {
  const where = "FROM deposits WHERE user_id = ? AND status IN ('awaiting','pending') ORDER BY id DESC LIMIT 1";
  return q1<PendingRow>(`SELECT id, amount, expires_at, status, slip, to_bank, bank_account_id, method, pay_url, gateway_id ${where}`, userId).catch((error: { errno?: number }) =>
    error?.errno === 1054 ? q1<PendingRow>(`SELECT id, amount, expires_at, status, slip, to_bank, bank_account_id ${where}`, userId) : Promise.reject(error),
  );
}

/**
 * What the member still waits on staff for: pending withdrawals and the status of their open deposit (the
 * same reads as the member state). Two small queries, for screens that check every few seconds and read
 * the whole state only when this changes.
 */
export async function reviewWait(userId: number) {
  const [withdrawals, deposit] = await Promise.all([
    q1<{ n: number }>("SELECT COUNT(*) AS n FROM withdrawals WHERE user_id = ? AND status = 'pending'", userId),
    q1<{ status: string }>("SELECT status FROM deposits WHERE user_id = ? AND status IN ('awaiting','pending') ORDER BY id DESC LIMIT 1", userId),
  ]);
  return { withdrawalsPending: Number(withdrawals?.n ?? 0), depositStatus: deposit?.status ?? null };
}

export async function memberState(userId: number, { fresh = false }: { fresh?: boolean } = {}): Promise<MemberState | null> {
  const u = await q1<{
    id: number;
    phone: string | null;
    name: string;
    balance: number;
    cashback_balance: number;
    affiliate_balance: number;
    turnover_required: number;
    ref_code: string;
    bank_code: string | null;
    bank_account: string | null;
    bank_name: string | null;
    status: string;
  }>(
    `SELECT id, phone, name, balance, cashback_balance, affiliate_balance, turnover_required, ref_code, bank_code, bank_account, bank_name, status
     FROM users WHERE id = ? AND role = 'member'`,
    userId,
  );
  if (!u || u.status !== "active") return null;
  const now = Date.now();
  const today = dayKey(now);
  const todayStart = dayStartMs(today);
  const monthStart = dayStartMs(`${today.slice(0, 8)}01`);
  const { activities } = await getSettings();
  const since = now - 3 * 24 * 60 * 60_000;
  // Everything that does not wait on something else, at once; the counts and sums are one query (member-numbers).
  const week = tournamentWeek(now);
  const numbers = memberNumbersQuery(userId, {
    today,
    todayStart,
    monthStart,
    weekFrom: week.key,
    weekTo: week.last,
    checkinSince: checkinSince(now, activities.checkin.withinDays || 1),
    shopSince: checkinSince(now, activities.shop.withinDays || 1),
  });
  const missionsOn = liveMissions(activities).length > 0;
  const [account, points, counted, lastCheckin, pending, options, turnoverFrom, reviewed, missionsClaimed] = await Promise.all([
    q1<{ username: string; status: string }>("SELECT username, status FROM game_accounts WHERE user_id = ?", userId),
    pointsOf(userId),
    q1<Record<string, unknown>>(numbers.sql, ...numbers.params).then(numbers.read),
    q1<{ day_key: string; streak_day: number }>("SELECT day_key, streak_day FROM member_checkins WHERE user_id = ? ORDER BY day_key DESC LIMIT 1", userId),
    pendingOf(userId),
    depositOptions(u.phone),
    Number(u.turnover_required) > 0
      ? q<{ type: string; note: string | null; amount: number; created_at: number }>(
          "SELECT type, note, amount, created_at FROM transactions WHERE user_id = ? AND wallet = 'balance' AND type IN ('bonus','game','level_bonus') AND amount > 0 ORDER BY id DESC LIMIT 3",
          userId,
        )
      : Promise.resolve([]),
    q<{ id: number; kind: "deposit" | "withdraw"; status: string; amount: number; note: string | null; at: number }>(
      // QR deposits are announced by the deposit screen itself, so only bank transfers here.
      `SELECT id, 'deposit' AS kind, status, amount, note, reviewed_at AS at FROM deposits
         WHERE user_id = ? AND status IN ('approved','rejected') AND reviewed_at >= ? AND reviewed_by IS NOT NULL
       UNION ALL
       SELECT id, 'withdraw' AS kind, status, amount, note, reviewed_at AS at FROM withdrawals
         WHERE user_id = ? AND status IN ('approved','rejected') AND reviewed_at >= ?
       ORDER BY at DESC LIMIT 10`,
      userId,
      since,
      userId,
      since,
    ),
    // Before the back office's migration 21 there is no table yet: nothing claimed.
    missionsOn
      ? tolerateMissingTable(() => q<{ mission_id: string }>("SELECT mission_id FROM member_missions WHERE user_id = ? AND day_key = ?", userId, today), [])
      : Promise.resolve([]),
  ]);
  const [game, level, pendingLogo, pendingAuto] = await Promise.all([
    account ? liveGame(account.username, fresh) : Promise.resolve(null),
    levelOf(userId, activities.levels, counted.bets),
    pending?.method === "gateway" && pending.gateway_id ? gatewayLogoOf(Number(pending.gateway_id)) : Promise.resolve(null),
    pending && pending.method !== "gateway" ? autoMatched(pending.bank_account_id) : Promise.resolve(false),
  ]);
  const streak = checkinDay(lastCheckin ? { dayKey: lastCheckin.day_key, streakDay: Number(lastCheckin.streak_day) } : null, today);
  const parseBank = (s: string | null) => {
    try {
      return s ? (JSON.parse(s) as { bank: string; account: string; name: string }) : null;
    } catch {
      return null;
    }
  };
  return {
    id: u.id,
    phone: u.phone ?? "",
    name: u.name,
    siteBalance: Number(u.balance),
    gameBalance: game ? game.balance : null,
    cashback: Number(u.cashback_balance),
    affiliate: Number(u.affiliate_balance),
    turnoverRequired: Number(u.turnover_required),
    points,
    refCode: u.ref_code,
    invited: counted.invited,
    commissionMonth: counted.commission,
    totalBets: counted.bets,
    level: level?.index ?? null,
    game: account ? { active: account.status === "active" } : null,
    bank: u.bank_code && u.bank_account && u.bank_name ? { code: u.bank_code, account: maskAccount(u.bank_account), name: u.bank_name } : null,
    checkin: {
      claimedToday: streak.claimed,
      day: streak.day,
      streak: streak.claimed ? streak.day : streak.day - 1,
      missing: checkinMissing(activities.checkin, counted.checkinDeposits),
    },
    wheel: { spinsToday: counted.spins },
    shop: { mineToday: counted.redeemed, deposited: counted.shopDeposits },
    pendingDeposit: pending
      ? {
          id: pending.id,
          amount: Number(pending.amount),
          expiresAt: Number(pending.expires_at),
          status: pending.status,
          hasSlip: !!pending.slip,
          bank: parseBank(pending.to_bank),
          method: pending.method === "gateway" ? ("gateway" as const) : ("bank" as const),
          payUrl: pending.pay_url?.startsWith("https://") ? pending.pay_url : null,
          logo: pendingLogo,
          auto: pendingAuto,
        }
      : null,
    depositOptions: options,
    turnoverFrom: turnoverFrom.map((r) => ({ kind: r.type, note: r.note, amount: Number(r.amount), at: Number(r.created_at) })),
    withdrawalsPending: counted.withdrawalsPending,
    recentReviews: reviewed.map((r) => ({ id: `${r.kind}-${r.id}`, kind: r.kind, status: r.status, amount: Number(r.amount), note: r.note, at: Number(r.at) })),
    withdrawalsToday: counted.withdrawalsToday,
    missions: { deposited: counted.depositedToday, bets: counted.betsToday, claimed: missionsClaimed.map((r) => r.mission_id) },
    tournament: { bets: counted.betsWeek },
    lastDepositAt: counted.lastDeposit > 0 ? counted.lastDeposit : null,
  };
}

export interface HistoryRow {
  id: string;
  at: number;
  kind: "deposit" | "withdraw" | "tx";
  type: string;
  amount: number;
  status: string;
  note: string | null;
}

/** Deposits, withdrawals and other wallet moves, newest first (the wallet page's history). A bonus is its own `bonus` row. */
export async function memberHistory(userId: number, limit = 30): Promise<HistoryRow[]> {
  const [deposits, withdrawals, tx] = await Promise.all([
    q<{ id: number; amount: number; status: string; created_at: number; note: string | null }>(
      "SELECT id, amount, status, created_at, note FROM deposits WHERE user_id = ? AND status <> 'awaiting' ORDER BY id DESC LIMIT ?",
      userId,
      limit,
    ),
    q<{ id: number; amount: number; status: string; created_at: number; note: string | null }>(
      "SELECT id, amount, status, created_at, note FROM withdrawals WHERE user_id = ? ORDER BY id DESC LIMIT ?",
      userId,
      limit,
    ),
    q<{ id: number; type: string; amount: number; wallet: string; created_at: number; note: string | null }>(
      `SELECT id, type, amount, wallet, created_at, note FROM transactions
       WHERE user_id = ? AND type NOT IN ('deposit','withdraw','withdraw_refund','game_in','game_out') ORDER BY id DESC LIMIT ?`,
      userId,
      limit,
    ),
  ]);
  const rows: HistoryRow[] = [
    ...deposits.map((d) => ({ id: `d${d.id}`, at: Number(d.created_at), kind: "deposit" as const, type: "deposit", amount: Number(d.amount), status: d.status, note: d.note })),
    ...withdrawals.map((w) => ({ id: `w${w.id}`, at: Number(w.created_at), kind: "withdraw" as const, type: "withdraw", amount: -Number(w.amount), status: w.status, note: w.note })),
    ...tx.map((t) => ({ id: `t${t.id}`, at: Number(t.created_at), kind: "tx" as const, type: t.wallet === "balance" ? t.type : `${t.wallet}:${t.type}`, amount: Number(t.amount), status: "done", note: null })),
  ];
  return rows.sort((a, b) => b.at - a.at).slice(0, limit);
}
