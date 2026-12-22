"use client";

import { ArrowLeftRight } from "lucide-react";
import Image from "next/image";
import type { CSSProperties } from "react";
import { useId } from "react";
import { useI18n } from "@/i18n/client";
import { cx } from "@/lib/format";
import { useSiteInfo } from "@/lib/site-info";
import { useAppState } from "@/lib/store";
import { TRANSFER_GAME_IDS, TRANSFER_GAME_NAME, TRANSFER_LOGO, type TransferGameId } from "@/lib/transfer-games";
import { useUI } from "@/lib/ui";
import { GameIcon } from "../game-icon";

/** Each game's own light behind its logo (an oklch hue): Pussy888's gold, 918Kiss's pink. */
const HUE: Record<TransferGameId, number> = { pussy888: 62, kiss918: 355 };

/**
 * Pussy888 and 918Kiss near the top of the home page, each on a card lit in its logo's colour. They are
 * played in their own apps with money moved in from the main balance, so a card opens the game's sheet:
 * sign in, open an account, or move money. Only games staff show (and this server has keys for) appear.
 */
export function TransferGames() {
  const site = useSiteInfo();
  const { member } = useAppState();
  const { openTransfer } = useUI();
  const { t } = useI18n();
  const titleId = useId();
  const games = TRANSFER_GAME_IDS.filter((id) => site?.transferGames[id]?.live);
  if (games.length === 0) return null;
  return (
    <section aria-labelledby={titleId} className="px-4 pt-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id={titleId} className="flex items-center gap-2 font-display text-[1.3125rem] leading-tight text-cream [&:lang(km)]:leading-[1.45]">
          <GameIcon name="fire" size={28} className="size-7 shrink-0 self-center" />
          {t("เกมส์แอปยอดฮิต")}
        </h2>
        <span className="shrink-0 text-sm text-mist">{t("โยกเงินเข้าเล่นได้ทันที")}</span>
      </div>
      <ul className={cx("mt-3 grid gap-3", games.length > 1 ? "grid-cols-2" : "grid-cols-1")}>
        {games.map((id) => {
          const logo = TRANSFER_LOGO[id];
          const account = member?.transfer.games.find((g) => g.product === id)?.account ?? null;
          return (
            <li key={id}>
              <button
                type="button"
                onClick={() => openTransfer(id)}
                aria-haspopup="dialog"
                style={{ "--h": HUE[id] } as CSSProperties}
                className="app-game-card flex w-full flex-col items-center gap-2.5 px-3 pt-4 pb-3 text-center"
              >
                <span className="grid h-20 w-full place-items-center">
                  <Image src={logo.src} alt="" width={logo.width} height={logo.height} sizes="10rem" className="max-h-20 w-auto max-w-full object-contain drop-shadow-[0_0.375rem_0.75rem_oklch(0.05_0.02_var(--velvet-h)/0.65)]" />
                </span>
                <span className="font-display text-base leading-tight font-semibold text-cream">{TRANSFER_GAME_NAME[id]}</span>
                <span className="btn btn-ruby min-h-10 w-full px-2 text-sm">
                  {account ? <ArrowLeftRight className="size-4" aria-hidden /> : null}
                  {account ? t("โยกเงิน / เข้าเล่น") : member ? t("เปิดบัญชีฟรี") : t("สมัครเล่นเลย")}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
