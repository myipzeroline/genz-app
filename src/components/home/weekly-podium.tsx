"use client";

import { ChevronRight } from "lucide-react";
import { useId } from "react";
import { useI18n } from "@/i18n/client";
import { cx, formatMoney } from "@/lib/format";
import { useSiteInfo } from "@/lib/site-info";
import { useClockSeconds } from "@/lib/time";
import type { TournamentBoard } from "@/server/public";
import { GameIcon } from "../game-icon";

const baht = (satang: number) => `฿${formatMoney(satang / 100, satang % 100 === 0 ? 0 : 2)}`;

/** The podium's three places, drawn second, first, third; the pedestal heights follow the place. */
const PODIUM = [
  { index: 1, medal: "medal-2", height: "h-16" },
  { index: 0, medal: "medal-1", height: "h-24" },
  { index: 2, medal: "medal-3", height: "h-12" },
] as const;

/**
 * This week's tournament as a podium on a gold-edged card: the first three prizes, who holds each place now
 * (phones masked) or that it is still open, and the time left. The whole table opens in the activity
 * sheet (#tournament). Hidden while staff have the tournament switched off.
 */
export function WeeklyPodium({ board }: { board: TournamentBoard | null }) {
  const site = useSiteInfo();
  const { t } = useI18n();
  const titleId = useId();
  const now = useClockSeconds(!!board);
  const rules = site?.tournament;
  if (!board || !rules || rules.prizes.length === 0) return null;

  const secondsLeft = now === null ? null : Math.max(0, Math.floor(board.week.endsAt / 1000 - now));
  const timeLeft = (s: number) => {
    const d = Math.floor(s / 86_400);
    const h = Math.floor((s % 86_400) / 3600);
    const m = Math.floor((s % 3600) / 60);
    return d > 0 ? t("{d} วัน {h} ชม.", { d, h }) : h > 0 ? t("{h} ชม. {m} นาที", { h, m }) : t("{m} นาที", { m });
  };

  return (
    <section aria-labelledby={titleId} className="px-4 pt-10">
      <div className="panel-gold px-4 pt-4 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <h2 id={titleId} className="flex items-center gap-2 font-display text-[1.3125rem] leading-tight text-cream [&:lang(km)]:leading-[1.45]">
            <GameIcon name="trophy" size={28} className="size-7 shrink-0" />
            {t("ทัวร์นาเมนต์ประจำสัปดาห์")}
          </h2>
          {secondsLeft !== null && secondsLeft > 0 ? (
            <span className="rounded-full bg-velvet-950/70 px-2.5 py-0.5 text-xs font-semibold text-gold-200 tabular-nums shadow-[inset_0_0_0_1px_var(--color-gold-700)]">
              {t("จบใน {time}", { time: timeLeft(secondsLeft) })}
            </span>
          ) : null}
        </div>

        <ol className="mt-5 grid grid-cols-3 items-end gap-2">
          {PODIUM.map(({ index, medal, height }) => {
            const prize = rules.prizes[index];
            if (prize === undefined) return <li key={index} aria-hidden />;
            const place = board.places[index];
            const first = index === 0;
            return (
              <li key={index} className={cx("flex min-w-0 flex-col items-center text-center", first ? "order-2" : index === 1 ? "order-1" : "order-3")}>
                <span className="sr-only">{t("อันดับ {rank}", { rank: index + 1 })}</span>
                <GameIcon name={medal} size={first ? 56 : 44} className={first ? "size-14" : "size-11"} />
                <p className="mt-1 w-full truncate text-xs text-mist tabular-nums">{place ? place.phone : t("ยังว่าง")}</p>
                <div
                  className={cx(
                    "mt-1.5 grid w-full place-items-center rounded-t-lg border-x border-t px-1",
                    height,
                    first ? "border-gold-500 bg-[linear-gradient(180deg,var(--color-velvet-700),var(--color-velvet-900))]" : "border-gold-700 bg-[linear-gradient(180deg,var(--color-velvet-800),var(--color-velvet-950))]",
                  )}
                >
                  <span className={cx("font-display leading-none font-bold tabular-nums", first ? "text-xl text-gold-300" : "text-base text-gold-200")}>{baht(prize)}</span>
                </div>
              </li>
            );
          })}
        </ol>

        <a href="#tournament" aria-haspopup="dialog" className="btn btn-outline mt-4 w-full text-[0.9375rem]">
          {t("ดูอันดับทั้งหมด")}
          <ChevronRight className="size-4" aria-hidden />
        </a>
      </div>
    </section>
  );
}
