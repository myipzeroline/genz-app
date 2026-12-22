"use client";

import { useI18n } from "@/i18n/client";
import { newYearAt, newYearOf } from "@/lib/seasons";
import { useClockSeconds } from "@/lib/time";
import { GameIcon } from "../game-icon";

/**
 * Under the New Year theme, a gold-edged strip under the announcements: the time left to the new year (midnight
 * in Bangkok), ticking, the seconds shown on its last day; once it has come, the greeting. Before the browser
 * knows the time it keeps its place, so nothing below it moves.
 */
export function NewYearBanner() {
  const { t } = useI18n();
  const now = useClockSeconds(true);
  if (now === null) return <div className="mx-4 mt-3 h-[3.75rem]" aria-hidden />;

  const year = newYearOf(now * 1000);
  const left = Math.max(0, Math.floor(newYearAt(year) / 1000) - now);
  const d = Math.floor(left / 86_400);
  const h = Math.floor((left % 86_400) / 3600);
  const m = Math.floor((left % 3600) / 60);
  const s = left % 60;

  return (
    <section
      aria-label={t("ปีใหม่ {year}", { year })}
      className="mx-4 mt-3 flex min-h-[3.75rem] items-center gap-3 rounded-2xl border border-gold-600/70 bg-[linear-gradient(100deg,var(--color-velvet-850),var(--color-velvet-900))] px-3.5 py-2.5 shadow-[0_0.5rem_1.25rem_oklch(0.04_0.03_var(--velvet-h)/0.5)]"
    >
      <GameIcon name="party" size={36} className="size-9 shrink-0" />
      {left > 0 ? (
        <p className="min-w-0 leading-tight">
          <span className="block text-xs text-mist">{t("นับถอยหลังสู่ปี {year}", { year })}</span>
          <span className="gold-type block font-display text-[1.1875rem] font-bold tabular-nums">
            {d > 0 ? t("อีก {d} วัน {h} ชม. {m} นาที", { d, h, m }) : t("อีก {h} ชม. {m} นาที {s} วินาที", { h, m, s })}
          </span>
        </p>
      ) : (
        <p className="gold-type min-w-0 font-display text-[1.3125rem] leading-tight font-bold">{t("สวัสดีปีใหม่ {year}", { year })}</p>
      )}
    </section>
  );
}
