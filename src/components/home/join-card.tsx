"use client";

import { ArrowDownToLine, ArrowUpFromLine } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useI18n } from "@/i18n/client";
import { formatMoney } from "@/lib/format";
import { useTier } from "@/lib/levels";
import { totalBalance, useAppState, type Member } from "@/lib/store";
import { useUI } from "@/lib/ui";
import { GameIcon } from "../game-icon";
import { RollingNumber } from "../rolling-number";
import { TierBadge } from "../tier-badge";

/** The first-deposit offer staff switched on (promotions: once per member, a bonus, for everyone), in satang. */
export type FirstDepositOffer = { percent: number; maxBonus: number; minDeposit: number; turnoverX: number };

const baht = (satang: number) => formatMoney(Math.round(satang / 100), 0);

/**
 * The member's wallet at the top of the home page: the balance, deposit and withdraw on a gold-edged card.
 * Until the server answers, a device that was signed in keeps its place (lib/member-hint).
 */
export function MemberWallet() {
  const { member, loaded } = useAppState();
  if (member) return <Wallet member={member} />;
  return loaded ? null : <div className="hero-pending mx-4 mt-4 h-[9.75rem] rounded-sm bg-velvet-900/60" aria-hidden />;
}

/**
 * The sign-up checkpoint after the games: the offer and the sign-up's first field on a gold-edged card
 * that a band of light passes over as it comes into view. The number typed here goes into the sign-up sheet, so
 * only the password is left. Visitors only; a device that was signed in hides it until the server answers.
 */
export function JoinCard({ offer, providers }: { offer: FirstDepositOffer | null; providers: number }) {
  const { member } = useAppState();
  const [revealRef, reveal] = useReveal<HTMLDivElement>();
  if (member) return null;
  return (
    <section className="hero-guest px-4 pt-10">
      <div ref={revealRef} data-reveal={reveal} className="panel-gold join-glow relative overflow-hidden">
        <Welcome offer={offer} providers={providers} />
      </div>
    </section>
  );
}

/**
 * When to play the page's one moment of motion (globals.css, [data-reveal]): at once when the piece is
 * already on screen (or motion is reduced), otherwise held at its start until it scrolls into view.
 */
function useReveal<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [state, setState] = useState<"ready" | "go" | undefined>(undefined);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "reduced";
    if (still || el.getBoundingClientRect().top < window.innerHeight * 0.85) {
      setState("go");
      return;
    }
    setState("ready");
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        setState("go");
        observer.disconnect();
      },
      { threshold: 0.3 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, state] as const;
}

function Welcome({ offer, providers }: { offer: FirstDepositOffer | null; providers: number }) {
  const { t, rich } = useI18n();
  const { openAuth } = useUI();
  const titleId = useId();
  const phoneId = useId();
  const [phone, setPhone] = useState("");

  const conditions = offer
    ? [
        offer.maxBonus > 0 ? t("สูงสุด ฿{amount}", { amount: baht(offer.maxBonus) }) : null,
        offer.minDeposit > 0 ? t("ฝากขั้นต่ำ ฿{amount}", { amount: baht(offer.minDeposit) }) : null,
        offer.turnoverX > 0 ? t("เทิร์น {x} เท่าของยอดฝาก+โบนัส", { x: offer.turnoverX }) : null,
      ].filter((line): line is string => line !== null)
    : [];

  const proof = [t("เครดิตเข้าอัตโนมัติ"), providers > 0 ? t("{n} ค่าย", { n: providers }) : t("ข้อมูลเข้ารหัส"), t("แอดมิน 24 ชม.")];

  const start = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    openAuth("register", phone);
  };

  return (
    <div className="relative px-5 pt-6 pb-6" aria-labelledby={titleId} role="group">
      {/* Khmer and Lao stack marks above and below the line: their headline gets more room between lines */}
      <h2 id={titleId} className="font-display text-[2.125rem] leading-[1.25] text-balance text-cream min-[400px]:text-[2.375rem] [&:lang(km)]:leading-[1.4] [&:lang(lo)]:leading-[1.4]">
        {offer
          ? rich("รับโบนัสฝากแรก {percent}", { percent: <span className="gold-type font-bold whitespace-nowrap">{offer.percent}%</span> })
          : rich("ครบทุกค่าย {rest}", { rest: <span className="gold-type inline-block">{t("จบในบัญชีเดียว")}</span> })}
      </h2>
      <p className="mt-2 text-[0.9375rem] leading-relaxed text-pretty text-mist">
        {offer ? conditions.join(" · ") : t("สมัครด้วยเบอร์มือถือ ไม่ต้องโหลดแอป")}
      </p>

      <form onSubmit={start} noValidate className="mt-5">
        <label htmlFor={phoneId} className="block text-sm font-semibold text-gold-200">
          {t("เบอร์มือถือ")}
        </label>
        <input
          id={phoneId}
          name="phone"
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          enterKeyHint="go"
          maxLength={10}
          placeholder="0812345678"
          value={phone}
          onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
          className="field-light mt-2 tabular-nums"
        />
        <button type="submit" className="btn btn-lg btn-ruby gloss mt-3 w-full font-display text-[1.1875rem] font-bold">
          {t("สมัครฟรี")}
        </button>
        <p className="mt-1 text-center text-sm text-mist">
          {t("มีบัญชีแล้ว?")}{" "}
          <button type="button" onClick={() => openAuth("login", phone)} className="min-h-11 px-1 font-semibold text-gold-300 underline decoration-gold-600 hover:text-gold-200">
            {t("เข้าสู่ระบบ")}
          </button>
        </p>
      </form>

      {/* What the visitor can count on, in one line under the form */}
      <ul className="mt-5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-[0.8125rem] text-mist">
        {proof.map((line, i) => (
          <li key={line} className="flex items-center gap-3 whitespace-nowrap">
            {i > 0 ? <Sparkle /> : null}
            {line}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The logo's four-pointed gold sparkle, between the items of a line of proof. */
function Sparkle() {
  return (
    <svg aria-hidden viewBox="0 0 10 10" className="size-2.5 shrink-0 fill-gold-400">
      <path d="M5 0Q5.6 4.4 10 5Q5.6 5.6 5 10Q4.4 5.6 0 5Q4.4 4.4 5 0Z" />
    </svg>
  );
}

function Wallet({ member }: { member: Member }) {
  const { t, href } = useI18n();
  const tier = useTier(member);

  return (
    <div className="px-4 pt-4">
      <section aria-label={t("กระเป๋าเงิน")} className="panel-gold p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm text-mist">{t("ยอดเงินคงเหลือ")}</p>
            <p className="mt-1.5 text-[2rem] leading-none font-semibold text-cream tabular-nums">
              <RollingNumber value={totalBalance(member) / 100} prefix="฿" />
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1.5">
            {tier ? (
              <span className="flex items-center gap-1.5 rounded-sm bg-velvet-950/70 py-1 pr-2.5 pl-1.5 text-sm font-semibold text-gold-300 shadow-[inset_0_0_0_1px_var(--color-gold-700)]">
                <TierBadge level={tier.index} size={20} />
                {tier.tier.name}
              </span>
            ) : null}
            <span className="flex items-center gap-1 text-xs font-semibold text-gold-300 tabular-nums">
              <GameIcon name="coin" size={16} className="size-4" />
              {t("{n} แต้ม", { n: member.points.toLocaleString("en-US") })}
            </span>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <Link href={href("/wallet#deposit")} className="btn btn-ruby">
            <ArrowDownToLine className="size-5" aria-hidden />
            {t("ฝากเงิน")}
          </Link>
          <Link href={href("/wallet#withdraw")} className="btn btn-outline">
            <ArrowUpFromLine className="size-5" aria-hidden />
            {t("ถอนเงิน")}
          </Link>
        </div>
      </section>
    </div>
  );
}
