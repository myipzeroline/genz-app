import "server-only";
import { q1 } from "@/server/db";
import { memberLevelOf, type LevelSettings, type LevelTier } from "@/server/rules/activities";

/**
 * VIP levels (back office: /activities). A member's level follows their lifetime game wagers and
 * never goes down; the back office records each level reached (member_levels) and pays its bonus.
 */

/** The highest level recorded for this member (0 = the first). */
export async function reachedLevel(userId: number): Promise<number> {
  try {
    return Number((await q1<{ l: number | null }>("SELECT MAX(level) AS l FROM member_levels WHERE user_id = ?", userId))?.l ?? 0);
  } catch (error) {
    // The back office creates the table (its migration 15); until then nobody has moved up.
    if ([1146, 1142].includes((error as { errno?: number }).errno ?? 0)) return 0;
    throw error;
  }
}

/** All wagers ever, summed from the games' transactions (satang). */
export async function lifetimeBets(userId: number): Promise<number> {
  return Number((await q1<{ s: number | string | null }>("SELECT SUM(bets) AS s FROM game_daily_stats WHERE user_id = ?", userId))?.s ?? 0);
}

/** The member's level now, or null while levels are switched off. */
export async function levelOf(userId: number, levels: LevelSettings, bets?: number): Promise<{ index: number; tier: LevelTier } | null> {
  if (!levels.enabled || levels.tiers.length === 0) return null;
  const [b, reached] = await Promise.all([bets ?? lifetimeBets(userId), reachedLevel(userId)]);
  const index = memberLevelOf(levels.tiers, b, reached);
  return { index, tier: levels.tiers[index] };
}

/** Withdrawn today (not rejected), in satang. */
export async function withdrawnSince(userId: number, since: number): Promise<number> {
  return Number((await q1<{ s: number | string | null }>("SELECT SUM(amount) AS s FROM withdrawals WHERE user_id = ? AND created_at >= ? AND status <> 'rejected'", userId, since))?.s ?? 0);
}
