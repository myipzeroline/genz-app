import { createHmac } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";

/*
 * TrueMoney Wallet's webhook (route.ts): what it keeps and what it answers. No database: the account lookup and the
 * writes are recorded here.
 */
const db = vi.hoisted(() => ({
  account: undefined as { id: number; webhook_secret: string | null } | undefined,
  runs: [] as { sql: string; params: unknown[] }[],
}));
vi.mock("@/server/db", () => ({
  q1: async () => db.account,
  run: async (sql: string, ...params: unknown[]) => {
    db.runs.push({ sql, params });
    return { changes: 1, lastId: 1 };
  },
  tolerateMissingColumn: async <T,>(fn: () => Promise<T>) => fn(),
}));

import { sealWebhookSecret } from "@/server/payments/truemoney";
import { GET, POST } from "./route";

const TOKEN = "AbCdEfGhIjKlMnOpQrStUvWx";
const SECRET = "tmn-secret-key-123";
const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64url");
const sign = (payload: unknown, secret = SECRET) => {
  const signed = `${b64({ alg: "HS256", typ: "JWT" })}.${b64(payload)}`;
  return `${signed}.${createHmac("sha256", secret).update(signed).digest("base64url")}`;
};
const transfer = {
  event_type: "P2P",
  received_time: "2026-11-14T00:47:48+0700",
  amount: 2000,
  sender_mobile: "0928966548",
  message: "",
  channel: "",
  sender_name: "ศิริศักดิ์ เขี***",
  transaction_id: "50060509514253",
  unique_transid: 7010534144,
  iat: 1794592069,
};

const post = (body: string, token = TOKEN, type = "application/json") =>
  POST(new Request(`https://example.com/api/truemoney/${token}`, { method: "POST", body, headers: { "content-type": type } }), {
    params: Promise.resolve({ token }),
  });
const inserts = () => db.runs.filter((r) => r.sql.includes("INSERT INTO bank_notices"));
const marked = (column: string) => db.runs.some((r) => r.sql.includes(`SET ${column} = ?`));

const savedKey = process.env.GAME_SECRET_KEY;
beforeAll(() => {
  process.env.GAME_SECRET_KEY = "ef".repeat(32);
});
afterAll(() => {
  if (savedKey === undefined) delete process.env.GAME_SECRET_KEY;
  else process.env.GAME_SECRET_KEY = savedKey;
});
beforeEach(() => {
  db.account = { id: 5, webhook_secret: sealWebhookSecret(5, SECRET) };
  db.runs = [];
});

describe("TrueMoney's webhook", () => {
  test("a signed transfer is kept for the back office to credit, and the address marked as reached", async () => {
    const res = await post(JSON.stringify({ message: sign(transfer) }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, code: 200, message: "Success." });
    expect(marked("webhook_seen_at")).toBe(true);
    const [insert] = inserts();
    expect(inserts()).toHaveLength(1);
    const [key, account, amount, at, , name, sender, type, text, reason] = insert.params;
    expect([key, account, amount, at, name, sender, type, reason]).toEqual([
      "tm:5:50060509514253",
      5,
      2000,
      Date.UTC(2026, 10, 13, 17, 47, 48),
      "ศิริศักดิ์ เขี***",
      "0928966548",
      "P2P",
      null,
    ]);
    expect(JSON.parse(text as string)).toEqual(transfer);
    expect(insert.sql).toContain("ON DUPLICATE KEY UPDATE");
  });

  test("a form-encoded message is read too", async () => {
    const res = await post(`message=${encodeURIComponent(sign(transfer))}`, TOKEN, "application/x-www-form-urlencoded");
    expect(res.status).toBe(200);
    expect(inserts()).toHaveLength(1);
  });

  test("a message signed with another key is refused, kept nowhere, and noted for staff", async () => {
    const res = await post(JSON.stringify({ message: sign(transfer, "someone-else-key") }));
    expect(res.status).toBe(401);
    expect(inserts()).toHaveLength(0);
    expect(marked("webhook_bad_at")).toBe(true);
  });

  test("while no secret key is saved, a transfer is kept marked unsigned (never credited by itself)", async () => {
    db.account = { id: 5, webhook_secret: null };
    const res = await post(JSON.stringify({ message: sign(transfer, "any-key-at-all") }));
    expect(res.status).toBe(200);
    expect(inserts()).toHaveLength(1);
    expect(inserts()[0].params.at(-2)).toBe("unsigned");
  });

  test("TrueMoney trying the address (no message, not a JWT, or no money in it) is answered and nothing kept", async () => {
    for (const body of ["{}", JSON.stringify({ message: "" }), JSON.stringify({ message: "hello" }), JSON.stringify({ message: sign({ event_type: "P2P" }) })]) {
      db.runs = [];
      const res = await post(body);
      expect(res.status).toBe(200);
      expect(inserts()).toHaveLength(0);
      expect(marked("webhook_bad_at")).toBe(false);
      expect(marked("webhook_seen_at")).toBe(true);
    }
  });

  test("an address that is no TrueMoney account's is not found", async () => {
    expect((await post("{}", "short")).status).toBe(404);
    db.account = undefined;
    expect((await post(JSON.stringify({ message: sign(transfer) }))).status).toBe(404);
    expect(db.runs).toHaveLength(0);
  });

  test("a key that cannot be opened (another GAME_SECRET_KEY) asks TrueMoney to try again later", async () => {
    db.account = { id: 6, webhook_secret: sealWebhookSecret(5, SECRET) };
    const res = await post(JSON.stringify({ message: sign(transfer) }));
    expect(res.status).toBe(503);
    expect(inserts()).toHaveLength(0);
  });

  test("a body too large is refused before it is read", async () => {
    const res = await post(JSON.stringify({ message: "x".repeat(20_000) }));
    expect(res.status).toBe(413);
    expect(inserts()).toHaveLength(0);
  });

  test("opening the address says whether it exists", async () => {
    const get = (token: string) => GET(new Request(`https://example.com/api/truemoney/${token}`), { params: Promise.resolve({ token }) });
    expect((await get(TOKEN)).status).toBe(200);
    db.account = undefined;
    expect((await get(TOKEN)).status).toBe(404);
    expect((await get("x")).status).toBe(404);
  });
});
