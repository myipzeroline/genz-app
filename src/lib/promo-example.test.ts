import { describe, expect, test } from "vitest";
import { exampleDeposit } from "./promo-example";

// Satang: ฿200 = 200_00.
describe("the deposit a promotion's example on the promotions page is worked on", () => {
  test("a round ฿1,000, or the minimum when higher", () => {
    expect(exampleDeposit({ minDeposit: 0, bonusPercent: 20, maxBonus: 500_00, withdrawCapMax: 0, maxDeposit: 0 })).toBe(1_000_00);
    expect(exampleDeposit({ minDeposit: 2_000_00, bonusPercent: 20, maxBonus: 500_00, withdrawCapMax: 0, maxDeposit: 0 })).toBe(2_000_00);
  });

  test("with a fixed withdrawal most, the deposit that reaches the most bonus: deposit 200 get 300, withdraw at most 3,000 → 200", () => {
    expect(exampleDeposit({ minDeposit: 200_00, bonusPercent: 50, maxBonus: 100_00, withdrawCapMax: 3_000_00, maxDeposit: 0 })).toBe(200_00);
  });

  test("never above the most a deposit may be with it", () => {
    expect(exampleDeposit({ minDeposit: 0, bonusPercent: 10, maxBonus: 0, withdrawCapMax: 300_00, maxDeposit: 0 })).toBe(300_00);
  });

  test("the minimum, when the most bonus is reached below it", () => {
    expect(exampleDeposit({ minDeposit: 500_00, bonusPercent: 100, maxBonus: 100_00, withdrawCapMax: 3_000_00, maxDeposit: 0 })).toBe(500_00);
  });

  test("with a most deposit, never above it: deposit 200 get 300 taking ฿200 only is worked on ฿200", () => {
    expect(exampleDeposit({ minDeposit: 200_00, bonusPercent: 50, maxBonus: 100_00, withdrawCapMax: 0, maxDeposit: 200_00 })).toBe(200_00);
    expect(exampleDeposit({ minDeposit: 0, bonusPercent: 10, maxBonus: 0, withdrawCapMax: 0, maxDeposit: 500_00 })).toBe(500_00);
  });
});
