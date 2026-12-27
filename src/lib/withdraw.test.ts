import { describe, expect, test } from "vitest";
import { WITHDRAW_STEP, withdrawableUnits, withdrawAll, withdrawLeast, withdrawUnderCap } from "./withdraw";

// Satang: ฿100 = 100_00.
const limits = { min: 100_00, max: 50_000_00 };

describe("a withdrawal of everything, in whole baht", () => {
  test("the satang under a baht stay in the wallet", () => {
    expect(WITHDRAW_STEP).toBe(1_00);
    expect(withdrawableUnits(1_234_56)).toBe(1_234_00);
    expect(withdrawableUnits(-5)).toBe(0);
  });

  test("the least is the minimum set, up to a whole baht, never under one", () => {
    expect(withdrawLeast(100_00)).toBe(100_00);
    expect(withdrawLeast(99_50)).toBe(100_00);
    expect(withdrawLeast(0)).toBe(1_00);
  });

  test("everything, at most the maximum per withdrawal and what is left of the day; which one held it back", () => {
    expect(withdrawAll(1_234_56, limits)).toEqual({ ok: true, units: 1_234_00, capped: null });
    expect(withdrawAll(80_000_00, limits)).toEqual({ ok: true, units: 50_000_00, capped: "max" });
    expect(withdrawAll(3_000_00, { ...limits, left: 2_000_00 })).toEqual({ ok: true, units: 2_000_00, capped: "day" });
  });

  test("short of the minimum: because of the balance, or of the day's limit", () => {
    expect(withdrawAll(99_99, limits)).toEqual({ ok: false, short: "balance" });
    expect(withdrawAll(3_000_00, { ...limits, left: 50_00 })).toEqual({ ok: false, short: "day" });
  });
});

describe("a withdrawal of everything under a withdrawal cap (อั้นถอน)", () => {
  test("what is above the room the cap leaves is cut, and the rest goes", () => {
    // Deposit ฿100, cap 5×: ฿500 may go out of a ฿2,300 balance, ฿1,800 is cut.
    expect(withdrawUnderCap(2_300_00, 500_00, limits)).toEqual({ ok: true, units: 500_00, capped: null, cut: 1_800_00 });
  });

  test("under the room nothing is cut: everything goes", () => {
    expect(withdrawUnderCap(320_50, 500_00, limits)).toEqual({ ok: true, units: 320_00, capped: null, cut: 0 });
  });

  test("the usual limits apply to what is left: a room above the most per withdrawal leaves the rest for next time, uncut", () => {
    expect(withdrawUnderCap(90_000_00, 60_000_00, limits)).toEqual({ ok: true, units: 50_000_00, capped: "max", cut: 30_000_00 });
  });

  test("a room under the minimum: nothing goes and nothing is cut", () => {
    expect(withdrawUnderCap(2_300_00, 50_00, limits)).toEqual({ ok: false, short: "cap" });
    expect(withdrawUnderCap(2_300_00, 0, limits)).toEqual({ ok: false, short: "cap" });
  });

  test("no cap: the balance itself, nothing cut", () => {
    expect(withdrawUnderCap(2_300_00, null, limits)).toEqual({ ok: true, units: 2_300_00, capped: null, cut: 0 });
    expect(withdrawUnderCap(50_00, null, limits)).toEqual({ ok: false, short: "balance" });
  });
});
