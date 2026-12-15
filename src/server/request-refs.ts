import "server-only";
import { uuidv7 } from "@/lib/uuid";
import { q, run, tolerateMissingColumn } from "@/server/db";

/**
 * Request numbers: each deposit, withdrawal, wheel spin and reward redemption gets a UUIDv7 when it is
 * made, and every line written for it (the statement, point moves, the back office's game transfers) is
 * named by it. The back office's migration 27 adds the column, and its services/request-refs.ts numbers
 * rows from before. Until that migration has run, a request goes by its old name (DP000123), as before.
 */
export type RequestKind = "DP" | "WD" | "WH" | "RD";

const TABLE: Record<RequestKind, string> = { DP: "deposits", WD: "withdrawals", WH: "wheel_spins", RD: "member_redemptions" };

let ready = false;
/** Whether the database has the column yet (once it has, it always will). */
async function numbersReady(): Promise<boolean> {
  if (!ready) ready = await tolerateMissingColumn(async () => (await q("SELECT ref FROM deposits LIMIT 0"), true), false);
  return ready;
}

/**
 * Give a request made in this transaction its number, and return what its lines are to be named. `ref`:
 * the number it already has elsewhere (a gateway deposit's reference, which the gateway knows it by).
 */
export async function numberRequest(kind: RequestKind, id: number, now: number, ref: string = uuidv7(now)): Promise<string> {
  if (!(await numbersReady())) return `${kind}${String(id).padStart(6, "0")}`;
  await run(`UPDATE ${TABLE[kind]} SET ref = ? WHERE id = ?`, ref, id);
  return ref;
}
