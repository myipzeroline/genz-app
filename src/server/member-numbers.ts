/**
 * The member state's single numbers (counts and sums) in one round trip: one SELECT whose columns are
 * scalar subqueries, each kept beside its own parameters so their order cannot drift. Before, each was its
 * own query, and one member's state took a dozen pool connections at once. Pure (no imports), so it can be
 * checked outside Next.
 */

type Read = readonly [sql: string, ...params: (string | number)[]];

/** Several "SELECT <one value> FROM ..." reads as one query; `read` turns its row into numbers (NULL as 0). */
export function scalarsQuery<K extends string>(reads: Record<K, Read>) {
  const keys = Object.keys(reads) as K[];
  return {
    sql: `SELECT ${keys.map((k) => `(${reads[k][0]}) AS ${k}`).join(", ")}`,
    params: keys.flatMap((k) => reads[k].slice(1) as (string | number)[]),
    read: (row: Partial<Record<K, unknown>> | null | undefined) =>
      Object.fromEntries(keys.map((k) => [k, row?.[k] === null || row?.[k] === undefined ? 0 : Number(row[k])])) as Record<K, number>,
  };
}

export interface MemberNumbersAt {
  /** day key (YYYY-MM-DD) and the start of today and of this month, Bangkok time */
  today: string;
  todayStart: number;
  monthStart: number;
  /** from when deposits count toward the check-in and the point shop */
  checkinSince: number;
  shopSince: number;
  /** the tournament week's first and last day keys */
  weekFrom: string;
  weekTo: string;
}

export function memberNumbersQuery(userId: number, at: MemberNumbersAt) {
  return scalarsQuery({
    invited: ["SELECT COUNT(*) FROM users WHERE upline1_id = ?", userId],
    commission: ["SELECT SUM(amount) FROM transactions WHERE user_id = ? AND type = 'aff_earn' AND created_at >= ?", userId, at.monthStart],
    bets: ["SELECT SUM(bets) FROM game_daily_stats WHERE user_id = ?", userId],
    spins: ["SELECT COUNT(*) FROM wheel_spins WHERE user_id = ? AND created_at >= ?", userId, at.todayStart],
    redeemed: ["SELECT COUNT(*) FROM member_redemptions WHERE user_id = ? AND day_key = ?", userId, at.today],
    withdrawalsToday: ["SELECT COUNT(*) FROM withdrawals WHERE user_id = ? AND created_at >= ? AND status <> 'rejected'", userId, at.todayStart],
    checkinDeposits: ["SELECT SUM(amount) FROM deposits WHERE user_id = ? AND status = 'approved' AND reviewed_at >= ?", userId, at.checkinSince],
    shopDeposits: ["SELECT SUM(amount) FROM deposits WHERE user_id = ? AND status = 'approved' AND reviewed_at >= ?", userId, at.shopSince],
    withdrawalsPending: ["SELECT COUNT(*) FROM withdrawals WHERE user_id = ? AND status = 'pending'", userId],
    // today's facts for the daily missions
    depositedToday: ["SELECT SUM(amount) FROM deposits WHERE user_id = ? AND status = 'approved' AND reviewed_at >= ?", userId, at.todayStart],
    betsToday: ["SELECT SUM(bets) FROM game_daily_stats WHERE user_id = ? AND day_key = ?", userId, at.today],
    // the member's wagers in the tournament week
    betsWeek: ["SELECT SUM(bets) FROM game_daily_stats WHERE user_id = ? AND day_key BETWEEN ? AND ?", userId, at.weekFrom, at.weekTo],
    // when the last deposit was credited (0: never), for the promotions for members coming back
    lastDeposit: ["SELECT MAX(COALESCE(reviewed_at, created_at)) FROM deposits WHERE user_id = ? AND status = 'approved'", userId],
  });
}
