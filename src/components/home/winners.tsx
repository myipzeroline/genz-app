import objTrophy from "@/assets/art/obj-trophy.webp";
import { getI18n } from "@/i18n/server";
import { cx, formatMoney } from "@/lib/format";
import type { Win } from "@/server/public";
import { GameIcon } from "../game-icon";
import { SectionHeading } from "../section-heading";

const MEDALS = ["medal-1", "medal-2", "medal-3"] as const;
const PEDESTAL = ["h-20", "h-14", "h-10"];

/** The members who won most in the games over the last 7 days, from the daily game figures. Shown once there are three. */
export async function Winners({ winners }: { winners: Win[] }) {
  const { t } = await getI18n();
  if (winners.length < 3) return null;
  const [first, second, third, ...rest] = winners;

  return (
    <section id="winners" aria-labelledby="winners-title" className="scroll-mt-32 px-4 pt-10">
      <SectionHeading id="winners-title" art={objTrophy} aside={<span className="text-sm text-mist">{t("7 วันล่าสุด")}</span>}>
        {t("อันดับผู้ชนะ")}
      </SectionHeading>

      <ol className="mt-5 grid grid-cols-3 items-end gap-2">
        <Podium winner={first} rank={1} label={t("อันดับ {rank}", { rank: 1 })} className="order-2" />
        <Podium winner={second} rank={2} label={t("อันดับ {rank}", { rank: 2 })} className="order-1" />
        <Podium winner={third} rank={3} label={t("อันดับ {rank}", { rank: 3 })} className="order-3" />
      </ol>

      {rest.length > 0 ? (
        <ol start={4} className="mt-4 divide-y divide-velvet-800 rounded-2xl border border-velvet-800 bg-velvet-900">
          {rest.map((winner, i) => (
            <li key={winner.id} className="flex items-center gap-3 px-3 py-2.5">
              <span className="w-5 shrink-0 text-center text-sm text-dust tabular-nums">{i + 4}</span>
              <GameIcon name="slot-machine" size={32} className="size-8 shrink-0" />
              <p className="min-w-0 flex-1 text-sm text-cream tabular-nums">{winner.phone}</p>
              <p className="font-semibold text-gold-400 tabular-nums">฿{formatMoney(winner.amount / 100, 0)}</p>
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}

function Podium({ winner, rank, label, className }: { winner: Win; rank: 1 | 2 | 3; label: string; className?: string }) {
  const champion = rank === 1;
  return (
    <li className={cx("flex min-w-0 flex-col items-center text-center", className)}>
      <span className="sr-only">{label}</span>
      <GameIcon name={MEDALS[rank - 1]} size={champion ? 64 : 48} className={cx(champion ? "float-soft size-16" : "size-12")} />
      <p className="mt-1 text-xs text-mist tabular-nums">{winner.phone}</p>
      <p className={cx("font-semibold text-gold-400 tabular-nums", champion ? "text-lg" : "text-[0.9375rem]")}>฿{formatMoney(winner.amount / 100, 0)}</p>
      <div
        aria-hidden
        className={cx(
          "mt-2 grid w-full place-items-start justify-center rounded-t-2xl border-x border-t pt-1.5",
          PEDESTAL[rank - 1],
          champion
            ? "border-gold-500 bg-[linear-gradient(180deg,var(--color-ruby-700),var(--color-velvet-900))]"
            : "border-velvet-700 bg-[linear-gradient(180deg,var(--color-velvet-800),var(--color-velvet-900))]",
        )}
      >
        <span className={cx("font-display text-xl font-bold", champion ? "text-gold-300" : "text-mist")}>{rank}</span>
      </div>
    </li>
  );
}
