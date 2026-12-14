import type { Mission } from "@/server/rules/activities";
import { formatMoney } from "./format";

/** Satang as baht, whole unless there are satang: 30000 → "฿300" */
const baht = (satang: number) => `฿${formatMoney(satang / 100, satang % 100 === 0 ? 0 : 2)}`;

/** A daily mission's goal in words ("ฝากเงินครบ ฿300"), for its card and the rules sheet. */
export function missionTitle(m: Pick<Mission, "kind" | "target">, t: (key: string, vars?: Record<string, string | number>) => string) {
  if (m.kind === "deposit") return t("ฝากเงินครบ {amount}", { amount: baht(m.target) });
  if (m.kind === "play") return t("เล่นเกมครบ {amount}", { amount: baht(m.target) });
  if (m.kind === "checkin") return t("เช็คอินวันนี้");
  return t("หมุนกงล้อ {n} ครั้ง", { n: m.target });
}
