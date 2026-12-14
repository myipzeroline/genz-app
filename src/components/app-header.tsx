"use client";

import Link from "next/link";
import { useI18n } from "@/i18n/client";
import { formatMoney } from "@/lib/format";
import { useTier } from "@/lib/levels";
import { totalBalance, useAppState } from "@/lib/store";
import { useUI } from "@/lib/ui";
import { Emoji } from "./emoji";
import { LanguageButton } from "./language-switcher";
import { TierBadge } from "./tier-badge";
import { SITE } from "@/lib/site";
import { BrandMark } from "./brand-mark";
import { useSiteInfo } from "@/lib/site-info";

export function AppHeader() {
  const { member, loaded } = useAppState();
  const { openAuth, openAccount } = useUI();
  const { t, href } = useI18n();
  const tier = useTier(member);
  const brandName = useSiteInfo()?.brand.name ?? SITE.name;

  return (
    <header className="sticky top-0 z-(--z-header) flex h-16 items-center justify-between gap-3 border-b border-gold-700 bg-[linear-gradient(180deg,var(--color-ruby-700),var(--color-ruby-800))] px-4">
      <Link href={href("/")} className="wordmark -my-2 py-2" aria-label={t("{name} หน้าแรก", { name: brandName })}>
        {/* As big as the bar allows: 56 px, or 52 px on 360 px phones where a member's balance needs the room */}
        <BrandMark logoClassName="h-[3.25rem] min-[375px]:h-14" eager />
      </Link>

      <div className="flex items-center gap-2">
        <LanguageButton />
        {member ? (
          <button
            type="button"
            onClick={openAccount}
            className="flex min-h-11 items-center gap-2 rounded-full bg-ruby-900 py-1 pr-3 pl-1 text-sm text-gold-300 shadow-[inset_0_0_0_1px_var(--color-gold-700)] transition-colors hover:bg-velvet-850"
            aria-label={tier ? t("บัญชีของฉัน ระดับ {tier}", { tier: tier.tier.name }) : t("บัญชีของฉัน")}
          >
            <span className="grid size-9 place-items-center rounded-full bg-velvet-800 shadow-[inset_0_0_0_2px_var(--color-gold-500)]">
              <Emoji name="cat-face" size={24} className="w-6" />
            </span>
            {tier ? (
              <>
                <TierBadge level={tier.index} size={18} />
                <span className="font-semibold">{tier.tier.name}</span>
              </>
            ) : (
              <span className="font-semibold tabular-nums">
                {member.gameBalance === null && member.game ? t("บัญชี") : `฿${formatMoney(totalBalance(member) / 100, 0)}`}
              </span>
            )}
          </button>
        ) : !loaded ? (
          <span className="h-11 w-24 rounded-full bg-ruby-900/60" aria-hidden />
        ) : (
          <button
            type="button"
            onClick={() => openAuth("login")}
            className="btn min-h-11 rounded-full px-4 text-[0.9375rem] text-cream shadow-[inset_0_0_0_1px_var(--color-gold-600)] hover:bg-ruby-900"
          >
            {t("เข้าสู่ระบบ")}
          </button>
        )}
      </div>
    </header>
  );
}
