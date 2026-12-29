import { describe, expect, test, vi } from "vitest";

/*
 * Which deposit accounts credit a transfer by themselves, from their bank's LINE notifications: the deposit screen
 * says so on the bank-transfer choice ("เงินเข้าอัตโนมัติ", no slip asked) as the open deposit does. No database.
 */
const db = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[] }));
vi.mock("@/server/db", () => ({ q: async () => db.rows, q1: async () => undefined }));

import { creditsFromLine, receivingAccounts } from "@/server/deposit-accounts";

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
