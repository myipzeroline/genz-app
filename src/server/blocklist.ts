import "server-only";
import { q, q1 } from "@/server/db";
import {
  matchesBlock,
  normalizeAccount,
  normalizeName,
  normalizePhone,
  type BlockKind,
  type Identity,
} from "@/server/rules/blocklist";

/*
 * The back office's blocklist (bank accounts, phone numbers, names): whoever matches cannot sign up, sign in,
 * link a bank account, deposit, withdraw or take money into their wallet. Before its table exists nothing is.
 */

/** Whether anything about this person is on the blocklist. */
export async function isBlocked(who: Identity): Promise<boolean> {
  const keys: { kind: BlockKind; value: string }[] = [];
  if (who.phone) keys.push({ kind: "phone", value: normalizePhone(who.phone) });
  if (who.bankAccount)
    keys.push({ kind: "bank", value: normalizeAccount(who.bankAccount) });
  for (const n of [who.name, who.bankName])
    if (n && normalizeName(n))
      keys.push({ kind: "name", value: normalizeName(n) });
  if (keys.length === 0) return false;
  try {
    const rows = await q<{
      kind: BlockKind;
      bank_code: string | null;
      value: string;
    }>(
      `SELECT kind, bank_code, value FROM blocklist WHERE removed_at IS NULL AND (${keys.map(() => "(kind = ? AND value = ?)").join(" OR ")})`,
      ...keys.flatMap((k) => [k.kind, k.value]),
    );
    return rows.some((b) =>
      matchesBlock(
        { kind: b.kind, bankCode: b.bank_code, value: b.value },
        who,
      ),
    );
  } catch (error) {
    if ((error as { errno?: number }).errno === 1146) return false;
    throw error;
  }
}

/** Whether a member, as their account stands now (phone, name, bank account), is on the blocklist. */
export async function memberBlocked(userId: number): Promise<boolean> {
  const u = await q1<{
    phone: string | null;
    name: string | null;
    bank_code: string | null;
    bank_account: string | null;
    bank_name: string | null;
  }>(
    "SELECT phone, name, bank_code, bank_account, bank_name FROM users WHERE id = ?",
    userId,
  );
  return (
    !!u &&
    (await isBlocked({
      phone: u.phone,
      bankCode: u.bank_code,
      bankAccount: u.bank_account,
      name: u.name,
      bankName: u.bank_name,
    }))
  );
}

/** What a blocked member is told when they try to move money. */
export const BLOCKED_MESSAGE = "บัญชีนี้ทำรายการไม่ได้ กรุณาติดต่อแอดมิน";
