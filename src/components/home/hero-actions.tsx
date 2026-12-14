"use client";

import { ArrowDownToLine, ArrowUpFromLine, Headset, ShieldCheck, Zap } from "lucide-react";
import Link from "next/link";
import { useI18n } from "@/i18n/client";
import { formatMoney } from "@/lib/format";
import { totalBalance, useAppState, type Member } from "@/lib/store";
import { useUI } from "@/lib/ui";
import { Emoji } from "../emoji";
import { RollingNumber } from "../rolling-number";
import { useTier } from "@/lib/levels";
import { TierBadge } from "../tier-badge";

const TRUST = [
  { Icon: Zap, label: "เครดิตเข้าเกมอัตโนมัติ" },
  { Icon: ShieldCheck, label: "ข้อมูลเข้ารหัส" },
  { Icon: Headset, label: "แอดมิน 24 ชม." },
];

export function HeroActions() {
  const { member, loaded } = useAppState();
  const { openAuth } = useUI();
  const { t } = useI18n();

  if (member) return <WalletCard member={member} />;
  // Until the server says who this is, keep the space without flashing the sign-up buttons.
  if (!loaded) return <div className="mx-4 mt-3 h-[7.25rem] rounded-3xl bg-velvet-900/60" aria-hidden />;

  return (
    <div className="px-4 pt-3">
      {/* The page's one sign-up button. Logging in stays a quiet line here and a button in the header. */}
      <button type="button" onClick={() => openAuth("register")} className="btn btn-lg btn-ruby gloss w-full">
        {t("สมัครสมาชิก")}
      </button>
      <button type="button" onClick={() => openAuth("login")} className="mx-auto mt-1 block min-h-11 text-sm text-mist hover:text-cream">
        {t("มีบัญชีแล้ว?")} <span className="font-semibold text-gold-300">{t("เข้าสู่ระบบ")}</span>
      </button>
      {/* Items never break mid-word; longer languages wrap the row instead */}
      <ul className="mt-1 flex flex-wrap items-center justify-evenly gap-x-3 gap-y-1 text-[0.8125rem] text-mist">
        {TRUST.map(({ Icon, label }) => (
          <li key={label} className="flex items-center gap-1.5 whitespace-nowrap">
            <Icon className="size-4 text-gold-500" aria-hidden />
            {t(label)}
          </li>
        ))}
      </ul>
    </div>
  );
}

function WalletCard({ member }: { member: Member }) {
  const { t, href } = useI18n();
  const tier = useTier(member);
  const unknown = member.gameBalance === null && member.game !== null;

  return (
    <section aria-label={t("กระเป๋าเงิน")} className="mx-4 mt-3 rounded-3xl border border-velvet-700 bg-[linear-gradient(160deg,var(--color-velvet-850),var(--color-velvet-900))] p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-mist">{t("ยอดเงินคงเหลือ")}</p>
          <p className="mt-1.5 text-[1.875rem] leading-none font-semibold text-cream tabular-nums">
            {unknown ? "-" : <RollingNumber value={totalBalance(member) / 100} prefix="฿" />}
          </p>
          {member.gameCredits !== null ? (
            <p className="mt-1.5 text-xs text-dust">{t("ในแอป pussy888 เห็น {n} เครดิต", { n: formatMoney(member.gameCredits / 100) })}</p>
          ) : unknown ? (
            <p className="mt-1.5 text-xs text-dust">{t("กำลังโหลดยอดเงินในเกม")}</p>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          {tier ? (
            <span className="flex items-center gap-1.5 rounded-full bg-velvet-950 py-1 pr-3 pl-1.5 text-sm font-semibold text-gold-300 shadow-[inset_0_0_0_1px_var(--color-gold-700)]">
              <TierBadge level={tier.index} size={20} />
              {tier.tier.name}
            </span>
          ) : null}
          <span className="flex items-center gap-1 text-xs font-semibold text-gold-300">
            <Emoji name="coin" size={16} className="w-4" />
            {t("{n} แต้ม", { n: member.points.toLocaleString("en-US") })}
          </span>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Link href={href("/wallet#deposit")} className="btn btn-gold">
          <ArrowDownToLine className="size-5" aria-hidden />
          {t("ฝากเงิน")}
        </Link>
        <Link href={href("/wallet#withdraw")} className="btn btn-outline">
          <ArrowUpFromLine className="size-5" aria-hidden />
          {t("ถอนเงิน")}
        </Link>
      </div>
    </section>
  );
}
