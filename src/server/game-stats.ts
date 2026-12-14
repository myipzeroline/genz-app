import "server-only";
import { addDays, dayKey } from "@/server/rules/time";
import { q1, run, tx } from "@/server/db";
import { dayFigures } from "@/server/kickoff";

/**
 * A member's bets per day from Kickoff's report, saved so that bets count down the promotion
 * turnover requirement exactly once. The same rules as the back office's services/game-stats.ts,
 * which reads every player every few minutes; the member site reads one member live, before a
 * withdrawal that a requirement would block.
 */
export async function saveMemberDays(userId: number, days: { day: string; bets: number; houseWin: number }[], now = Date.now()) {
  for (const d of days) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.day)) continue;
    await tx(async () => {
      const row = await q1<{ counted_bets: number }>("SELECT counted_bets FROM game_daily_stats WHERE day_key = ? AND user_id = ? FOR UPDATE", d.day, userId);
      if (!row && d.bets === 0 && d.houseWin === 0) return;
      const counted = Number(row?.counted_bets ?? 0);
      const delta = Math.max(0, d.bets - counted);
      await run(
        `INSERT INTO game_daily_stats (day_key, user_id, bets, house_win, counted_bets, synced_at) VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE bets = VALUES(bets), house_win = VALUES(house_win), counted_bets = GREATEST(counted_bets, VALUES(counted_bets)), synced_at = VALUES(synced_at)`,
        d.day,
        userId,
        d.bets,
        d.houseWin,
        Math.max(counted, d.bets),
        now,
      );
      if (delta > 0) await run("UPDATE users SET turnover_required = GREATEST(0, turnover_required - ?) WHERE id = ? AND turnover_required > 0", delta, userId);
    });
  }
}

/**
 * Yesterday and today for one member, read live from Kickoff's daily report (the agent-wide list, one
 * call per day). Bets only: the house result stays 0 until the sign of Kickoff's win/lose is confirmed,
 * as in the back office's services/game-stats.ts.
 */
export async function syncMember(userId: number, now = Date.now()): Promise<void> {
  const account = await q1<{ username: string }>("SELECT username FROM game_accounts WHERE user_id = ?", userId);
  if (!account) return;
  const today = dayKey(now);
  const days: { day: string; bets: number; houseWin: number }[] = [];
  for (const day of [addDays(today, -1), today]) {
    const figures = await dayFigures(day);
    if (figures === null) return;
    const mine = figures.find((f) => f.username === account.username);
    if (mine) days.push({ day, bets: mine.bets, houseWin: 0 });
  }
  await saveMemberDays(userId, days, now);
}
