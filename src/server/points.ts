import "server-only";
import { q1, run, tx } from "@/server/db";

/** Loyalty points: a balance per member plus a ledger of every move (as in the back office). */
export type PointKind = "deposit" | "topup" | "adjust" | "wheel" | "checkin" | "redeem" | "mission";

export class InsufficientPointsError extends Error {
  constructor() {
    super("insufficient points");
  }
}

/** Add (or with a negative amount, take) points; never below zero. Joins the caller's transaction. Returns the new balance. */
export async function movePoints(userId: number, amount: number, kind: PointKind, { ref, note, now = Date.now() }: { ref?: string; note?: string; now?: number } = {}): Promise<number> {
  if (!Number.isInteger(amount) || amount === 0) throw new RangeError("points must be a non-zero integer");
  return tx(async () => {
    await run("INSERT INTO member_points (user_id, points, updated_at) VALUES (?, 0, ?) ON DUPLICATE KEY UPDATE user_id = user_id", userId, now);
    const changed = await run("UPDATE member_points SET points = points + ?, updated_at = ? WHERE user_id = ? AND points + ? >= 0", amount, now, userId, amount);
    if (changed.changes === 0) throw new InsufficientPointsError();
    const row = await q1<{ points: number }>("SELECT points FROM member_points WHERE user_id = ?", userId);
    await run(
      "INSERT INTO point_moves (user_id, amount, balance_after, kind, ref, note, actor_id, created_at) VALUES (?, ?, ?, ?, ?, ?, NULL, ?)",
      userId,
      amount,
      row!.points,
      kind,
      ref?.slice(0, 40) ?? null,
      note?.slice(0, 255) ?? null,
      now,
    );
    return Number(row!.points);
  });
}

export async function pointsOf(userId: number): Promise<number> {
  return Number((await q1<{ points: number }>("SELECT points FROM member_points WHERE user_id = ?", userId))?.points ?? 0);
}
