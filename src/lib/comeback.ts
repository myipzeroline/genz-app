/**
 * Promotions for members coming back: a promotion with away days set is only for members who haven't deposited
 * in that many days, counted from their last credited deposit, so a member who never deposited is new, not
 * coming back. The back office keeps the same rule (src/domain/comeback.ts there) and checks it again when it
 * credits the deposit.
 */

const DAY = 86_400_000;

/** Whether a member whose last credited deposit was at `lastDepositAt` (null: never) counts as away at `at`. */
export function isComeback(
  lastDepositAt: number | null,
  at: number,
  awayDays: number,
): boolean {
  if (awayDays <= 0) return true;
  if (lastDepositAt === null) return false;
  return at - lastDepositAt >= awayDays * DAY;
}

/** Whole days since the last credited deposit; null for a member who never deposited. */
export const awayDaysOf = (
  lastDepositAt: number | null,
  at: number,
): number | null =>
  lastDepositAt === null ? null : Math.floor((at - lastDepositAt) / DAY);
