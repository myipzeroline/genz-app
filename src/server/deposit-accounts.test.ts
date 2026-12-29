import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";

/*
 * Which deposit accounts credit a transfer by themselves, from their bank's LINE notifications: the deposit screen
 * says so on the bank-transfer choice ("เงินเข้าอัตโนมัติ", no slip asked) as the open deposit does. No database.
 */
const db = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[] }));
vi.mock("@/server/db", () => ({ q: async () => db.rows, q1: async () => undefined }));

import { sealWebhookSecret } from "@/server/payments/truemoney";
import { creditsFromLine, depositAccountsInUse, receivingAccounts } from "@/server/deposit-accounts";

const line = { notify_source: "line", notify_mid: "U1234" };

describe("creditsFromLine", () => {
  test("an account read from LINE credits by itself", () => {
    expect(creditsFromLine({ ...line, auto_credit: 1 })).toBe(true);
  });

  test("not once staff switch its automatic credit off: staff approve each match", () => {
    expect(creditsFromLine({ ...line, auto_credit: 0 })).toBe(false);
  });

  test("before the back office's migration 29 (no auto_credit column) it credits, as the back office does", () => {
    expect(creditsFromLine(line)).toBe(true);
  });

  test("an account not linked to LINE is checked by staff", () => {
    expect(creditsFromLine({ notify_source: null, notify_mid: null, auto_credit: 1 })).toBe(false);
    expect(creditsFromLine({ notify_source: "line", notify_mid: null, auto_credit: 1 })).toBe(false);
    expect(creditsFromLine({ auto_credit: 1 })).toBe(false);
  });
});

describe("receivingAccounts", () => {
  test("each account says whether it credits by itself", async () => {
    db.rows = [
      { id: 1, bank_code: "kbank", account_no: "1111111111", account_name: "เว็บ หนึ่ง", ...line, auto_credit: 1 },
      { id: 2, bank_code: "scb", account_no: "2222222222", account_name: "เว็บ สอง", notify_source: null, notify_mid: null, auto_credit: 1 },
      { id: 3, bank_code: "ktb", account_no: "3333333333", account_name: "เว็บ สาม", ...line, auto_credit: 0 },
    ];
    const list = await receivingAccounts();
    expect(list.map((a) => [a.id, a.auto])).toEqual([
      [1, true],
      [2, false],
      [3, false],
    ]);
  });
});

describe("TrueMoney Wallet accounts", () => {
  const savedKey = process.env.GAME_SECRET_KEY;
  beforeAll(() => {
    process.env.GAME_SECRET_KEY = "ab".repeat(32);
  });
  afterAll(() => {
    if (savedKey === undefined) delete process.env.GAME_SECRET_KEY;
    else process.env.GAME_SECRET_KEY = savedKey;
  });
  const wallet = (id: number, extra: Record<string, unknown>) => ({ id, bank_code: "truemoney", account_no: "0812345678", account_name: "เว็บ วอลเล็ท", ...extra });

  test("are never given for a bank transfer, and are offered once their secret key is kept", async () => {
    db.rows = [
      { id: 1, bank_code: "kbank", account_no: "1111111111", account_name: "เว็บ หนึ่ง", ...line, auto_credit: 1 },
      wallet(2, { webhook_secret: sealWebhookSecret(2, "secret-key-2"), auto_credit: 1 }),
      wallet(3, { webhook_secret: sealWebhookSecret(3, "secret-key-3"), auto_credit: 0 }),
      // no key yet, a key sealed for another account, and a row from before the back office's migration 43
      wallet(4, { webhook_secret: null }),
      wallet(5, { webhook_secret: sealWebhookSecret(9, "secret-key-9") }),
      wallet(6, {}),
    ];
    const { banks, wallets } = await depositAccountsInUse();
    expect(banks.map((a) => a.id)).toEqual([1]);
    expect(wallets.map((a) => [a.id, a.auto])).toEqual([
      [2, true],
      [3, false],
    ]);
    expect((await receivingAccounts()).map((a) => a.id)).toEqual([1]);
  });
});
