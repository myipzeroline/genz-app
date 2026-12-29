"use client";

import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Ban,
  Cake,
  Check,
  Clock3,
  Coins,
  Copy,
  Flame,
  Gift,
  History,
  ImageUp,
  KeyRound,
  Landmark,
  LoaderCircle,
  LockKeyhole,
  QrCode,
  ShieldCheck,
  Ticket,
  TriangleAlert,
  UserRound,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { Fragment, useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { popup, type PopupInput } from "@/lib/popup";
import { useI18n } from "@/i18n/client";
import { depositMost, exactDeposit, promoAmountProblem, promoBlock, promoSoon } from "@/lib/promo-offer";
import { withdrawableUnits, withdrawLeast, withdrawUnderCap } from "@/lib/withdraw";
import { PushNudge } from "../push-setting";
import { accountDigits, cx, formatAccountNo, formatCountdown, formatMoney } from "@/lib/format";
import { useTier } from "@/lib/levels";
import { useSiteInfo } from "@/lib/site-info";
import { refreshMember, sessionEnded, setMember, totalBalance, useAppState, type Member } from "@/lib/store";
import { useClockSeconds } from "@/lib/time";
import { TRANSFER_GAME_NAME } from "@/lib/transfer-games";
import { useUI } from "@/lib/ui";
import { WALLET_TABS, onWalletTab, showWalletTab, walletAddress, type WalletTab } from "@/lib/wallet-tabs";
import type { HistoryTab } from "@/lib/history";
import { HistoryPanel } from "./history-panel";
import {
  cancelDepositAction,
  changePasswordAction,
  claimAction,
  confirmDepositAction,
  createDepositAction,
  createGatewayDepositAction,
  depositStatusAction,
  setBankAction,
  setBirthdayAction,
  uploadSlipAction,
  voucherAction,
  withdrawAction,
  withdrawAllAction,
  type Result,
} from "@/server/actions";
import type { Promotion } from "@/server/public";
import { BANKS, BANK_NAMES, BANK_SHORT } from "@/server/rules/banks";
import { BankLogo } from "@/components/bank-logo";
import { ArtImage } from "@/lib/theme-art-context";

const baht = (satang: number, decimals: 0 | 2 = 2) => formatMoney(satang / 100, decimals);
/** A promotion's amounts with the satang they have (฿300.50 is not ฿301). */
const amountText = (satang: number) => formatMoney(satang / 100, satang % 100 === 0 ? 0 : 2);

/**
 * Run an action and take the member state it returns. A refusal pops up (signed out: why, with the way
 * back in); success is a toast, or a popup when `notice` makes one (news the member must not miss).
 */
function useRun() {
  const { t } = useI18n();
  const [busy, setBusy] = useState<string | null>(null);
  async function run<T>(
    key: string,
    action: () => Promise<Result<T>>,
    onDone?: (r: Extract<Result<T>, { ok: true }>) => void,
    notice?: (r: Extract<Result<T>, { ok: true }>) => PopupInput,
  ) {
    setBusy(key);
    try {
      const r = await action();
      if (!r.ok) {
        if (r.login) {
          // Signed out elsewhere or expired: a popup says why, with the way back in.
          void sessionEnded();
        } else {
          popup.error({ title: t("ทำรายการไม่สำเร็จ"), message: t(r.message, r.vars) });
          // The server may have moved on (a deposit expired, staff already reviewed it): show what it has now.
          void refreshMember();
        }
        return;
      }
      if (r.member !== undefined) setMember(r.member);
      const ok = r as Extract<Result<T>, { ok: true }>;
      if (notice) popup.show(notice(ok));
      else if (r.message) toast.success(t(r.message, r.vars));
      onDone?.(ok);
    } catch {
      toast.error(t("เชื่อมต่อไม่สำเร็จ ลองใหม่อีกครั้ง"));
    } finally {
      setBusy(null);
    }
  }
  return { busy, run };
}

function Card({ id, icon, title, children, className }: { id?: string; icon: ReactNode; title: string; children: ReactNode; className?: string }) {
  const headingId = useId();
  return (
    <section id={id} aria-labelledby={headingId} className={cx("scroll-mt-20 rounded-3xl border border-velvet-700 bg-velvet-900 p-4", className)}>
      <h2 id={headingId} className="flex items-center gap-2 font-display text-lg font-semibold text-cream">
        <span className="text-gold-400">{icon}</span>
        {title}
      </h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

/** A tab's content on the velvet board; the tab itself names it. */
function Panel({ children }: { children: ReactNode }) {
  return <div className="rounded-3xl border border-velvet-700 bg-velvet-900 p-4">{children}</div>;
}

const TAB_INFO: Record<WalletTab, { label: string; Icon: LucideIcon }> = {
  deposit: { label: "ฝากเงิน", Icon: ArrowDownToLine },
  withdraw: { label: "ถอนเงิน", Icon: ArrowUpFromLine },
  rewards: { label: "รางวัล", Icon: Gift },
  history: { label: "ประวัติ", Icon: History },
  account: { label: "บัญชี", Icon: UserRound },
};

/** The tab the address asks for (/wallet#withdraw), else Deposit. */
function tabFromAddress(): WalletTab {
  return walletAddress(window.location.hash).tab ?? "deposit";
}

/** Header height (h-16): the tabs stick right under it. */
const HEADER_PX = 64;

/**
 * From deep in a long tab, scroll back so the tabs sit under the header and the new tab starts at its
 * top. `anchor` marks where the tabs rest before they stick (the sticky bar itself always reads 64).
 */
function raiseTabs(anchor: HTMLElement | null) {
  if (anchor && anchor.getBoundingClientRect().top < HEADER_PX) anchor.scrollIntoView({ block: "start" });
}

/**
 * Deposit, withdraw, rewards, history and the member's account, one tab at a time under a short balance,
 * so nothing needs scrolling past. The tabs stay under the header while a long one scrolls.
 */
export function WalletScreen({ promotions }: { promotions: Promotion[] }) {
  const { member, loaded } = useAppState();
  const { openAuth } = useUI();
  const { t } = useI18n();
  const baseId = useId();
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const anchorRef = useRef<HTMLDivElement>(null);
  // The tabs are drawn only in the browser (once the member loads), so the address can choose one.
  const [tab, setTab] = useState<WalletTab>(() => (typeof window === "undefined" ? "deposit" : tabFromAddress()));

  function select(next: WalletTab) {
    setTab(next);
    raiseTabs(anchorRef.current);
    // Keep the address in step without a new history entry, so a refresh or a shared link opens the same tab.
    const url = new URL(window.location.href);
    url.hash = next === "deposit" ? "" : next;
    window.history.replaceState(null, "", url);
  }

  // The account sheet's Deposit / Withdraw while this page is open, and hash changes from Back/Forward.
  useEffect(() => {
    const off = onWalletTab((next) => {
      setTab(next);
      raiseTabs(anchorRef.current);
    });
    const onHash = () => setTab(tabFromAddress());
    window.addEventListener("hashchange", onHash);
    return () => {
      off();
      window.removeEventListener("hashchange", onHash);
    };
  }, []);

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const count = WALLET_TABS.length;
    const next =
      event.key === "ArrowRight"
        ? (index + 1) % count
        : event.key === "ArrowLeft"
          ? (index - 1 + count) % count
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? count - 1
              : null;
    if (next === null) return;
    event.preventDefault();
    select(WALLET_TABS[next]);
    tabRefs.current[next]?.focus();
  }

  if (!loaded) {
    return (
      <div className="flex flex-col gap-4 px-4 pt-4" aria-busy="true">
        <div className="h-40 rounded-3xl bg-velvet-900" />
        <div className="h-56 rounded-3xl bg-velvet-900" />
      </div>
    );
  }

  if (!member) {
    return (
      <div className="px-4 pt-10 text-center">
        <ArtImage name="wallet" sizes="6rem" preload draggable={false} className="mx-auto h-auto w-24 drop-shadow-[0_0.75rem_1rem_oklch(0.06_0.02_18/0.6)]" />
        <h1 className="mt-4 font-display text-2xl font-semibold text-cream">{t("ฝาก-ถอน")}</h1>
        <p className="mt-2 text-mist">{t("เข้าสู่ระบบเพื่อฝาก ถอน และเข้าเล่น")}</p>
        <div className="mx-auto mt-6 grid max-w-xs grid-cols-2 gap-3">
          <button type="button" onClick={() => openAuth("register")} className="btn btn-lg btn-ruby gloss">
            {t("สมัครสมาชิก")}
          </button>
          <button type="button" onClick={() => openAuth("login")} className="btn btn-lg btn-outline">
            {t("เข้าสู่ระบบ")}
          </button>
        </div>
      </div>
    );
  }

  // A dot on a tab that is waiting on the member, spelled out for screen readers.
  const waiting: Partial<Record<WalletTab, string>> = {};
  if (member.pendingDeposit) waiting.deposit = t("มีรายการฝากค้างอยู่");
  if (member.withdrawalsPending > 0) waiting.withdraw = t("มีรายการถอนรอโอน");
  if (member.cashback >= 100 || member.affiliate >= 100) waiting.rewards = t("มีรางวัลให้รับ");

  const panel = (id: WalletTab, content: ReactNode) => (
    // No display classes here: they would override the hidden attribute.
    <div role="tabpanel" id={`${baseId}-panel-${id}`} aria-labelledby={`${baseId}-tab-${id}`} hidden={tab !== id}>
      {content}
    </div>
  );

  return (
    <div className="flex flex-col gap-4 px-4 pt-4 pb-6">
      <h1 className="sr-only">{t("ฝาก-ถอน")}</h1>
      <BalanceCard member={member} />

      {/* Where the tabs rest before they stick; -mb-4 cancels the column gap it would add */}
      <div ref={anchorRef} aria-hidden className="-mb-4 scroll-mt-16" />
      <div className="sticky top-16 z-(--z-sticky) -mx-4 bg-velvet-950 px-4 py-2">
        <div role="tablist" aria-label={t("เมนูฝาก-ถอน")} className="grid grid-cols-5 gap-1 rounded-2xl border border-velvet-700 bg-velvet-900 p-1">
          {WALLET_TABS.map((id, i) => {
            const { label, Icon } = TAB_INFO[id];
            const selected = tab === id;
            return (
              <button
                key={id}
                ref={(el) => {
                  tabRefs.current[i] = el;
                }}
                type="button"
                role="tab"
                id={`${baseId}-tab-${id}`}
                aria-selected={selected}
                aria-controls={`${baseId}-panel-${id}`}
                tabIndex={selected ? 0 : -1}
                onKeyDown={(event) => onTabKeyDown(event, i)}
                onClick={() => select(id)}
                className="game-tab relative flex min-h-[3.75rem] flex-col items-center justify-center gap-1 rounded-xl px-0.5 text-[0.75rem] leading-tight font-semibold"
              >
                <Icon className="size-5" aria-hidden />
                <span className="text-balance">{t(label)}</span>
                {waiting[id] ? (
                  <>
                    <span className="absolute top-1.5 right-1.5 size-2.5 rounded-full bg-gold-400 shadow-[0_0_0_2px_var(--color-velvet-900)]" aria-hidden />
                    <span className="sr-only">{waiting[id]}</span>
                  </>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {panel(
        "deposit",
        <>
          <DepositCard member={member} promotions={promotions} />
          <HistoryLink to="deposit" label="ดูประวัติการฝาก" />
        </>,
      )}
      {panel(
        "withdraw",
        <>
          <WithdrawCard member={member} />
          <HistoryLink to="withdraw" label="ดูประวัติการถอน" />
        </>,
      )}
      {panel(
        "rewards",
        <>
          <RewardsCard member={member} />
          <HistoryLink to="reward" label="ดูประวัติโปรและกิจกรรม" />
        </>,
      )}
      {panel("history", <HistoryPanel active={tab === "history"} />)}
      {panel(
        "account",
        <div className="flex flex-col gap-4">
          <BirthdayCard member={member} />
          <PasswordCard />
        </div>,
      )}
    </div>
  );
}

/** Under a tab's card: its own list in the history tab. */
function HistoryLink({ to, label }: { to: HistoryTab; label: string }) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      onClick={() => showWalletTab("history", to)}
      className="mx-auto mt-3 flex min-h-11 items-center gap-1.5 text-sm font-semibold text-gold-300 underline decoration-gold-600 underline-offset-4 hover:text-gold-200"
    >
      <History className="size-4" aria-hidden />
      {t(label)}
    </button>
  );
}

/* ---------------------------------------------------------------- balance */

function BalanceCard({ member }: { member: Member }) {
  const { t } = useI18n();
  return (
    <section aria-label={t("ยอดเงิน")} className="rounded-3xl border border-gold-700 bg-[linear-gradient(160deg,var(--color-ruby-800),var(--color-velvet-900))] p-4">
      <p className="text-sm text-mist">{t("ยอดเงินคงเหลือ")}</p>
      <p className="mt-1 text-[2rem] leading-none font-semibold text-cream tabular-nums">{`฿${baht(totalBalance(member))}`}</p>
      {/* Points, cashback and referral earnings live on the Rewards tab; the turnover still owed, on Withdraw */}
    </section>
  );
}

/* ---------------------------------------------------------------- deposit */

const QUICK = [100, 300, 500, 1000];

type Method = "gateway" | "bank" | "wallet";

/**
 * Deposit: through the payment gateway (QR, credited automatically), by bank transfer with a slip that staff check, or
 * from the member's own TrueMoney Wallet (no deposit to make: the money is credited to the phone it comes from). With more
 * than one on offer the member picks; the amount and promotion carry across the first two.
 */
function DepositCard({ member, promotions }: { member: Member; promotions: Promotion[] }) {
  const { t } = useI18n();
  const site = useSiteInfo();
  const { busy, run } = useRun();
  const [amount, setAmount] = useState("");
  // Rendered only in the browser (after the member loads), so the address can choose the promotion: /wallet?promo=3#deposit
  const [{ now, wanted }] = useState(() => ({ now: Date.now(), wanted: Number(new URLSearchParams(window.location.search).get("promo")) }));
  // The credit guard (server/credit-guard): a bonus's turnover owed under its condition stops a new deposit, and credit
  // at or above its line takes no promotion. The server judges both again (with Pussy888's and 918Kiss's credit).
  const guard = member.guard;
  const turnoverHold = !!guard?.condition && member.turnoverRequired > 0;
  const credit = totalBalance(member) + member.transfer.inFlight;
  const overLine = guard?.promoLine !== null && guard?.promoLine !== undefined && credit >= guard.promoLine;
  // The promotions this member can take now, as the server judges them: coming back after a while, the hour
  // (happy hour), their birthday, a deposit streak, a first deposit (lib/promo-offer)
  const why = (p: Promotion) => promoBlock(p, member, now);
  const bonusPromos = overLine ? [] : promotions.filter((p) => p.bonusPercent > 0 && why(p) === null);
  const wantedPromo = promotions.find((p) => p.id === wanted && p.bonusPercent > 0 && !bonusPromos.includes(p));
  const notYours = wantedPromo ? why(wantedPromo) : null;
  // What the member could take soon: a happy hour later today, a streak under way, a birthday to enter
  const soon = promotions.filter((p) => p.bonusPercent > 0 && p.id !== wantedPromo?.id && !bonusPromos.includes(p) && promoSoon(p, member, now)).slice(0, 3);
  const [promotionId, setPromotionId] = useState<number | null>(() => (bonusPromos.some((p) => p.id === wanted) ? wanted : null));
  // A promotion takes the deposits its rules allow (lib/promo-offer promoAmountProblem): not the one amount it takes, or
  // over its most deposit or its fixed withdrawal most, is said as the amount is typed, and the deposit isn't made with
  // it until the amount or the choice changes (under its minimum the server says so, as before). The server checks too.
  const chosen = bonusPromos.find((p) => p.id === promotionId) ?? null;
  const typed = /^\d+$/.test(amount) ? Number(amount) * 100 : null;
  const misfit = chosen !== null && typed !== null ? promoAmountProblem(typed, chosen) : null;
  const promoHeld = misfit !== null && misfit !== "min";
  // Came for a promotion (its button: /wallet?promo=…) with credit at or above the line: it can't be taken now, so the
  // member is asked before a deposit without it is made (the server refuses one with it).
  const lineAsk = overLine && wantedPromo !== undefined;
  const goAhead = () =>
    !lineAsk ||
    window.confirm(t("ในบัญชีของคุณยังมีเครดิตคงเหลือ ฿{credit} จะไม่ได้รับโบนัสหากยืนยันการทำรายการ คุณต้องการยืนยันการทำรายการหรือไม่", { credit: baht(credit) }));
  const options = member.depositOptions;
  const [picked, setPicked] = useState<Method>("gateway");
  // The ways on offer now, in the picker's order: the member's pick while it is one of them, else the first (bank transfer
  // when none is, which then says so).
  const offered = METHODS.flatMap(({ id }) => ((id === "gateway" ? options.gateway : id === "bank" ? options.bank : options.wallet) ? [id] : []));
  const method: Method = offered.includes(picked) ? picked : (offered[0] ?? "bank");
  const pending = member.pendingDeposit;
  const wallet = site?.wallet;
  const promoPicker = overLine ? (
    promotions.some((p) => p.bonusPercent > 0) ? (
      <p className="flex items-start gap-2 rounded-xl border border-velvet-700 bg-velvet-950 px-3 py-2.5 text-sm text-mist">
        <LockKeyhole className="mt-0.5 size-4 shrink-0 text-gold-400" aria-hidden />
        <span className="text-pretty">
          {t("รับโปรได้เมื่อเครดิตเหลือน้อยกว่า ฿{line} (ตอนนี้ ฿{credit}) ฝากแบบไม่รับโปรได้ตามปกติ", {
            line: baht(guard!.promoLine!, 0),
            credit: baht(credit),
          })}
        </span>
      </p>
    ) : null
  ) : (
    <>
      {notYours && wantedPromo ? (
        <p className="rounded-xl border border-velvet-700 bg-velvet-950 px-3 py-2.5 text-sm text-mist">{t(notYours.message, { title: wantedPromo.title, ...notYours.vars })}</p>
      ) : null}
      <PromoPicker promos={bonusPromos} value={promotionId} onChange={setPromotionId} />
      {promoHeld && chosen ? (
        <p role="alert" className="text-sm text-coral text-pretty">
          {misfit === "exact"
            ? t("โปร {title} ต้องฝาก ฿{amount} พอดีเท่านั้น เปลี่ยนยอดฝาก หรือเลือกไม่รับโปร", { title: chosen.title, amount: baht(chosen.minDeposit) })
            : t("โปร {title} ฝากได้ไม่เกิน ฿{amount} ลดยอดฝาก หรือเลือกไม่รับโปร", { title: chosen.title, amount: baht(misfit === "max" ? chosen.maxDeposit : chosen.withdrawCapMax) })}
        </p>
      ) : null}
      {soon.length > 0 ? (
        <ul className="flex flex-col gap-1.5" aria-label={t("โปรที่ใกล้รับได้")}>
          {soon.map((p) => {
            const b = why(p)!;
            const Icon = p.streakDays > 0 ? Flame : p.birthday ? Cake : Clock3;
            return (
              <li key={p.id} className="flex items-start gap-2 text-xs leading-snug text-mist">
                <Icon className="mt-0.5 size-3.5 shrink-0 text-gold-400" aria-hidden />
                <span>{t(b.message, { title: p.title, ...b.vars })}</span>
              </li>
            );
          })}
        </ul>
      ) : null}
    </>
  );

  function submit(event: FormEvent) {
    event.preventDefault();
    if (promoHeld) return;
    const value = Number(amount);
    if (!Number.isInteger(value) || value <= 0) {
      toast.error(t("กรอกจำนวนเงินเป็นบาทเต็ม"));
      return;
    }
    if (!goAhead()) return;
    void run("create", () => createDepositAction({ amount: value, promotionId }));
  }

  if (pending) {
    return (
      <Panel>
        {pending.method === "gateway" ? <PendingQr deposit={pending} busy={busy} run={run} /> : <PendingDeposit deposit={pending} payer={member.bank} busy={busy} run={run} />}
        <PushNudge className="mt-4" />
      </Panel>
    );
  }

  if (turnoverHold) {
    return (
      <Panel>
        <p role="status" className="flex items-start gap-2 rounded-2xl border border-gold-700/60 bg-velvet-950 p-3 text-sm leading-snug text-mist">
          <LockKeyhole className="mt-0.5 size-4 shrink-0 text-gold-400" aria-hidden />
          <span className="text-pretty">
            {t("ยังมียอดเทิร์นจากโบนัสเหลืออีก ฿{amount} ฝากเพิ่มได้เมื่อเล่นครบ หรือเมื่อเครดิตเหลือน้อยกว่า ฿{line}", {
              amount: baht(member.turnoverRequired),
              line: baht(guard!.line),
            })}
          </span>
        </p>
      </Panel>
    );
  }

  return (
    <Panel>
      <div className="flex flex-col gap-4">
        {/* Under the credit guard's condition a deposit waits as held credit: said before the member pays */}
        {member.guard?.condition ? (
          <p className="flex items-start gap-2 rounded-2xl border border-gold-700/60 bg-velvet-950 p-3 text-sm leading-snug text-mist">
            <LockKeyhole className="mt-0.5 size-4 shrink-0 text-gold-400" aria-hidden />
            <span className="text-pretty">
              {t("คุณติดเงื่อนไขอยู่: ยอดฝากจะเข้า “เครดิตรอเติม” ที่หน้าแรก กดเติมได้เมื่อเครดิตเหลือน้อยกว่า ฿{line}", {
                line: (member.guard.line / 100).toLocaleString("en-US", { maximumFractionDigits: 2 }),
              })}
            </span>
          </p>
        ) : null}
        {offered.length > 1 ? (
          <MethodPicker
            methods={offered}
            value={method}
            onChange={setPicked}
            qrLogo={options.gateway?.logo ?? null}
            bankCode={options.bank?.code ?? null}
            bankAuto={options.bank?.auto ?? false}
            walletAuto={options.wallet?.auto ?? false}
          />
        ) : null}
        {method === "wallet" && options.wallet ? (
          <WalletDeposit wallet={options.wallet} phone={member.phone} />
        ) : method === "gateway" && options.gateway ? (
          <QrDepositForm
            member={member}
            limits={options.gateway}
            amount={amount}
            setAmount={setAmount}
            promotionId={promotionId}
            promoPicker={promoPicker}
            promoHeld={promoHeld}
            confirmFirst={goAhead}
            busy={busy}
            run={run}
          />
        ) : !member.bank ? (
          <BankForm intro={t("ผูกบัญชีธนาคารของคุณก่อน ฝากได้จากบัญชีนี้เท่านั้น และใช้รับเงินถอน ชื่อบัญชีต้องตรงกับชื่อของคุณ ตั้งได้ครั้งเดียว")} />
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-3">
            <AmountField
              amount={amount}
              setAmount={setAmount}
              quick={QUICK}
              placeholder={wallet ? t("ขั้นต่ำ {min} บาท", { min: baht(wallet.depositMin, 0) }) : "100"}
              error={
                wallet && amount !== ""
                  ? Number(amount) * 100 < wallet.depositMin
                    ? t("ฝากขั้นต่ำ {amount} บาท", { amount: baht(wallet.depositMin, 0) })
                    : Number(amount) * 100 > wallet.depositMax
                      ? t("ฝากได้สูงสุด {amount} บาทต่อครั้ง", { amount: baht(wallet.depositMax, 0) })
                      : null
                  : null
              }
            />
            {promoPicker}
            <button type="submit" disabled={busy !== null || promoHeld} className="btn btn-lg btn-gold w-full">
              {busy === "create" ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <ArrowDownToLine className="size-5" aria-hidden />}
              {t("สร้างรายการฝาก")}
            </button>
            <p className="text-xs text-dust">
              {t("ระบบจะแสดงบัญชีให้โอนและยอดที่ต้องโอน เมื่อเจ้าหน้าที่ตรวจแล้ว เครดิตจะเข้าอัตโนมัติ")}
            </p>
          </form>
        )}
      </div>
    </Panel>
  );
}

const METHODS: { id: Method; Icon: LucideIcon; label: string; hint: string }[] = [
  { id: "gateway", Icon: QrCode, label: "ฝากผ่าน QR", hint: "เงินเข้าอัตโนมัติ" },
  { id: "bank", Icon: Landmark, label: "โอนผ่านธนาคาร", hint: "แนบสลิป รอตรวจ" },
  { id: "wallet", Icon: Wallet, label: "ทรูมันนี่ วอลเล็ท", hint: "เงินเข้าอัตโนมัติ" },
];
/** A transfer to an account read from its bank's LINE notifications is credited by itself, no slip, as its open deposit says. */
const BANK_AUTO_HINT = "เงินเข้าอัตโนมัติ";
/** A TrueMoney Wallet staff check by hand (its automatic credit switched off). */
const WALLET_STAFF_HINT = "เจ้าหน้าที่ตรวจแล้วเติมให้";

/**
 * The ways to deposit on offer (two or three), as real radio buttons (arrow keys move between them) drawn like the
 * wallet's tabs, each with its logo. bankAuto: the account the member would transfer to is credited from LINE;
 * walletAuto: the TrueMoney Wallet credits by itself (DepositOptions).
 */
function MethodPicker({
  methods,
  value,
  onChange,
  qrLogo,
  bankCode,
  bankAuto,
  walletAuto,
}: {
  methods: Method[];
  value: Method;
  onChange: (method: Method) => void;
  qrLogo: string | null;
  bankCode: string | null;
  bankAuto: boolean;
  walletAuto: boolean;
}) {
  const { t } = useI18n();
  const name = useId();
  const mark = (id: Method, Icon: LucideIcon) =>
    id === "gateway" && qrLogo ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={qrLogo} alt="" width={24} height={24} className="size-6 shrink-0 object-contain" />
    ) : id === "bank" && bankCode ? (
      <BankLogo code={bankCode} size={24} />
    ) : id === "wallet" ? (
      <BankLogo code="truemoney" size={24} />
    ) : (
      <Icon className="size-5 shrink-0" aria-hidden />
    );
  const hintOf = (id: Method, hint: string) => (id === "bank" && bankAuto ? BANK_AUTO_HINT : id === "wallet" && !walletAuto ? WALLET_STAFF_HINT : hint);
  return (
    <fieldset>
      <legend className="sr-only">{t("วิธีฝากเงิน")}</legend>
      <div className={cx("grid gap-1 rounded-2xl border border-velvet-700 bg-velvet-950 p-1", methods.length > 2 ? "grid-cols-3" : "grid-cols-2")}>
        {METHODS.filter((m) => methods.includes(m.id)).map(({ id, Icon, label, hint }) => (
          <label key={id} className="game-tab relative flex min-h-16 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-center">
            <input type="radio" name={name} value={id} checked={value === id} onChange={() => onChange(id)} className="sr-only" />
            <span className="flex flex-wrap items-center justify-center gap-1.5 text-[0.9375rem] leading-tight font-semibold">
              {mark(id, Icon)}
              {t(label)}
            </span>
            <span className="text-xs leading-tight opacity-85">{t(hintOf(id, hint))}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** "0928966548" as people read a phone number: "092-896-6548". */
const phoneText = (phone: string) => {
  const d = phone.replace(/\D/g, "");
  return d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` : phone;
};

/**
 * Deposit from the member's own TrueMoney Wallet: no deposit to make and no slip. TrueMoney tells the site of the money and
 * the back office credits it to the member who signed up with the phone it came from. The wallet to send to (its number one
 * tap to copy), and the rule that the money must come from the wallet on the member's own number.
 */
function WalletDeposit({ wallet, phone }: { wallet: NonNullable<Member["depositOptions"]["wallet"]>; phone: string }) {
  const { t } = useI18n();
  async function copy() {
    try {
      await navigator.clipboard.writeText(accountDigits(wallet.account));
      toast.success(t("คัดลอก{what}แล้ว", { what: t("เบอร์วอลเล็ท") }));
    } catch {
      toast.error(t("คัดลอกไม่สำเร็จ"));
    }
  }
  return (
    <div className="flex flex-col gap-3">
      <TransferTo bank={{ bank: "truemoney", account: wallet.account, name: wallet.name }} onCopy={() => void copy()} wallet />
      <div className="flex gap-2.5 rounded-2xl border border-coral/45 bg-coral/10 p-3 text-sm leading-snug">
        <TriangleAlert className="mt-0.5 size-5 shrink-0 text-coral" aria-hidden />
        <div className="flex min-w-0 flex-col gap-1.5">
          <p className="font-semibold text-cream text-pretty">{t("โอนจากทรูมันนี่ วอลเล็ทเบอร์ที่สมัครไว้เท่านั้น")}</p>
          {phone ? (
            <p className="flex items-center gap-2 text-cream">
              <BankLogo code="truemoney" size={20} />
              <span className="min-w-0 tabular-nums">{t("เบอร์ของคุณ: {phone}", { phone: phoneText(phone) })}</span>
            </p>
          ) : null}
          <p className="text-mist text-pretty">{t("ถ้าโอนจากเบอร์อื่น เครดิตจะไม่เข้าอัตโนมัติ และต้องรอเจ้าหน้าที่ตรวจสอบ")}</p>
        </div>
      </div>
      <p className="text-sm text-mist text-pretty">
        {wallet.auto
          ? t("ไม่ต้องสร้างรายการฝาก โอนยอดที่ต้องการได้เลย เครดิตเข้าอัตโนมัติเมื่อเงินเข้าวอลเล็ท")
          : t("ไม่ต้องสร้างรายการฝาก โอนยอดที่ต้องการได้เลย เจ้าหน้าที่ตรวจแล้วเติมเครดิตให้")}
      </p>
      <p className="text-xs text-dust">{t("ยอดฝากผ่านทรูมันนี่ วอลเล็ทไม่รับโปรโมชั่น")}</p>
    </div>
  );
}

function AmountField({
  amount,
  setAmount,
  quick,
  placeholder,
  error,
}: {
  amount: string;
  setAmount: (v: string) => void;
  quick: number[];
  placeholder: string;
  /** shown under the field while the amount breaks a rule */
  error?: string | null;
}) {
  const { t } = useI18n();
  const errorId = useId();
  return (
    <>
      <label className="block">
        <span className="mb-1.5 block text-[0.9375rem] font-medium text-cream">{t("จำนวนเงิน (บาท)")}</span>
        <input
          inputMode="numeric"
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 7))}
          placeholder={placeholder}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className="field-input text-lg tabular-nums"
        />
        {error ? (
          <span id={errorId} className="mt-1.5 block text-sm text-coral">
            {error}
          </span>
        ) : null}
      </label>
      {quick.length > 0 ? (
        <div className="grid grid-cols-4 gap-2">
          {quick.map((q) => (
            <button key={q} type="button" onClick={() => setAmount(String(q))} className={cx("btn min-h-11 text-sm", amount === String(q) ? "btn-gold" : "btn-outline")}>
              {q.toLocaleString("en-US")}
            </button>
          ))}
        </div>
      ) : null}
    </>
  );
}

function PromoPicker({ promos, value, onChange }: { promos: Promotion[]; value: number | null; onChange: (id: number | null) => void }) {
  const { t } = useI18n();
  if (promos.length === 0) return null;
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1.5 text-[0.9375rem] font-medium text-cream">{t("รับโปรโมชั่น")}</legend>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-velvet-700 px-3 text-sm text-mist">
        <input type="radio" name="promo" checked={value === null} onChange={() => onChange(null)} className="size-5 accent-gold-400" />
        {t("ไม่รับโปรโมชั่น")}
      </label>
      {promos.map((p) => (
        <label key={p.id} className="flex cursor-pointer items-start gap-3 rounded-xl border border-velvet-700 px-3 py-2.5 text-sm">
          <input type="radio" name="promo" checked={value === p.id} onChange={() => onChange(p.id)} className="mt-0.5 size-5 shrink-0 accent-gold-400" />
          <span>
            <span className="block font-semibold text-cream">
              {p.title}
              {p.awayDays > 0 ? <span className="ml-2 inline-block rounded-full bg-gold-400 px-2 text-[0.6875rem] font-semibold text-gold-ink">{t("ต้อนรับกลับ")}</span> : null}
              {p.hours ? <span className="ml-2 inline-block rounded-full bg-gold-400 px-2 text-[0.6875rem] font-semibold text-gold-ink">{t("Happy hour")}</span> : null}
              {p.birthday ? <span className="ml-2 inline-block rounded-full bg-gold-400 px-2 text-[0.6875rem] font-semibold text-gold-ink">{t("วันเกิด")}</span> : null}
              {p.streakDays > 0 ? (
                <span className="ml-2 inline-block rounded-full bg-gold-400 px-2 text-[0.6875rem] font-semibold text-gold-ink">{t("ฝากครบ {n} วัน", { n: p.streakDays })}</span>
              ) : null}
              {p.firstDepositOnly ? <span className="ml-2 inline-block rounded-full bg-gold-400 px-2 text-[0.6875rem] font-semibold text-gold-ink">{t("ฝากแรก")}</span> : null}
            </span>
            <span className="block text-xs text-mist">
              {t("โบนัส {pct}%", { pct: p.bonusPercent })}
              {p.maxBonus > 0 ? ` · ${t("สูงสุด ฿{amount}", { amount: amountText(p.maxBonus) })}` : ""}
              {exactDeposit(p) !== null
                ? ` · ${t("ฝาก ฿{amount} พอดีเท่านั้น", { amount: amountText(p.minDeposit) })}`
                : p.minDeposit > 0
                  ? ` · ${t("ฝากขั้นต่ำ ฿{amount}", { amount: amountText(p.minDeposit) })}`
                  : ""}
              {p.turnoverX > 0 ? ` · ${t("ทำยอดเล่น {x} เท่าก่อนถอน", { x: p.turnoverX })}` : ""}
              {p.withdrawCapX > 0 ? ` · ${t("ถอนได้สูงสุด {x} เท่าของยอดฝาก", { x: p.withdrawCapX })}` : ""}
              {p.withdrawCapMax > 0 ? ` · ${t("ถอนได้สูงสุด ฿{amount}", { amount: amountText(p.withdrawCapMax) })}` : ""}
              {depositMost(p) > 0 && exactDeposit(p) === null ? ` · ${t("ฝากได้ไม่เกิน ฿{amount}", { amount: amountText(depositMost(p)) })}` : ""}
            </span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

/** The gateway takes whole hundreds of baht (or exactly 50). */
const qrAmountOk = (bahtValue: number) => Number.isInteger(bahtValue) && bahtValue > 0 && (bahtValue % 100 === 0 || bahtValue === 50);
const QR_QUICK = [50, 100, 500, 1000];
const QR_AMOUNT_RULE = "ยอดฝากผ่าน QR ต้องเป็น 50 บาท หรือหาร 100 ลงตัว เช่น 100, 500, 1,000";

/**
 * ZeroGatePay credits nothing paid against its conditions, and refunds nothing either: the member
 * reads them and ticks that they accept, every time (the server refuses a QR deposit without it).
 */
const QR_RULES: { Icon: LucideIcon; text: string }[] = [
  { Icon: Landmark, text: "โอนจากบัญชีที่ผูกไว้เท่านั้น" },
  { Icon: Coins, text: "โอนให้ตรงยอดที่หน้าชำระเงินแสดงทุกสตางค์ ห้ามเกินหรือขาด" },
  { Icon: Clock3, text: "โอนและแนบสลิปในหน้าชำระเงินภายใน 10 นาที" },
  { Icon: Ban, text: "ห้ามโอนซ้ำ หรือใช้ QR และข้อมูลจากรายการเก่า ทุกครั้งต้องสร้างรายการใหม่" },
];

function QrRules({ accepted, setAccepted, missing }: { accepted: boolean; setAccepted: (v: boolean) => void; missing: boolean }) {
  const { t } = useI18n();
  const headingId = useId();
  const errorId = useId();
  return (
    <section aria-labelledby={headingId} className="rounded-2xl border border-velvet-700 bg-velvet-950 p-3">
      <h3 id={headingId} className="flex items-center gap-2 text-[0.9375rem] font-semibold text-cream">
        <ShieldCheck className="size-5 text-gold-400" aria-hidden />
        {t("เงื่อนไขการฝากผ่าน QR")}
      </h3>
      <ul className="mt-2 flex flex-col gap-1.5 text-sm leading-snug text-mist">
        {QR_RULES.map(({ Icon, text }) => (
          <li key={text} className="flex gap-2">
            <Icon className="mt-0.5 size-4 shrink-0 text-gold-400" aria-hidden />
            <span className="text-pretty">{t(text)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-sm leading-snug text-coral text-pretty">{t("ไม่ทำตามเงื่อนไข จะไม่ได้รับเครดิต และขอคืนเงินไม่ได้ทุกกรณี")}</p>
      <label className="mt-2 flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium text-cream">
        <input
          type="checkbox"
          checked={accepted}
          onChange={(e) => setAccepted(e.target.checked)}
          aria-invalid={missing || undefined}
          aria-describedby={missing ? errorId : undefined}
          className="size-5 shrink-0 accent-gold-400"
        />
        {t("ฉันอ่านและยอมรับเงื่อนไขการฝากผ่าน QR")}
      </label>
      {missing ? (
        <p id={errorId} className="text-sm text-coral">
          {t("อ่านและยอมรับเงื่อนไขการฝากผ่าน QR ก่อน")}
        </p>
      ) : null}
    </section>
  );
}

function QrDepositForm({
  member,
  limits,
  amount,
  setAmount,
  promotionId,
  promoPicker,
  promoHeld = false,
  confirmFirst,
  busy,
  run,
}: {
  member: Member;
  limits: { min: number; max: number };
  amount: string;
  setAmount: (v: string) => void;
  promotionId: number | null;
  promoPicker: ReactNode;
  /** the chosen promotion doesn't take this amount (said under the picker): nothing is sent */
  promoHeld?: boolean;
  /** asked just before the deposit is made; false: nothing is sent (the member came for a promotion they can't take now) */
  confirmFirst?: () => boolean;
  busy: string | null;
  run: ReturnType<typeof useRun>["run"];
}) {
  const { t, locale } = useI18n();
  const [accepted, setAccepted] = useState(false);
  const [missing, setMissing] = useState(false);
  const min = limits.min / 100;
  const max = limits.max / 100;
  const value = Number(amount);
  const offStep = amount !== "" && value > 0 && !qrAmountOk(value);
  const ready = qrAmountOk(value) && value >= min && value <= max;

  // The money must come from the member's own account: bind it first (it also receives withdrawals).
  if (!member.bank) return <BankForm intro={t("ผูกบัญชีธนาคารของคุณก่อน ใช้ทั้งโอนฝากผ่าน QR และรับเงินถอน ชื่อบัญชีต้องตรงกับชื่อของคุณ ตั้งได้ครั้งเดียว")} />;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!Number.isInteger(value) || value <= 0) {
      toast.error(t("กรอกจำนวนเงินเป็นบาทเต็ม"));
      return;
    }
    if (!qrAmountOk(value)) {
      toast.error(t(QR_AMOUNT_RULE));
      return;
    }
    if (!accepted) {
      setMissing(true);
      return;
    }
    if (promoHeld) return;
    if (confirmFirst && !confirmFirst()) return;
    void run("qr", () => createGatewayDepositAction({ amount: value, promotionId, lang: locale, accepted }), (r) => window.location.assign(r.data.payUrl));
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <div className="flex items-center gap-3 rounded-2xl bg-velvet-950 p-3 text-sm">
        <BankLogo code={member.bank.code} size={36} />
        <div className="min-w-0">
          <p className="text-xs text-mist">{t("โอนจากบัญชีนี้เท่านั้น")}</p>
          <p className="truncate font-semibold text-cream">
            {t(BANK_NAMES[member.bank.code] ?? member.bank.code)} <span className="font-normal text-mist tabular-nums">{member.bank.account}</span>
          </p>
        </div>
      </div>
      <AmountField
        amount={amount}
        setAmount={setAmount}
        quick={QR_QUICK.filter((q) => q >= min && q <= max)}
        placeholder={t("ขั้นต่ำ {min} บาท", { min: baht(limits.min, 0) })}
        error={
          amount !== "" && value < min
            ? t("ฝากขั้นต่ำ {amount} บาท", { amount: baht(limits.min, 0) })
            : amount !== "" && value > max
              ? t("ฝากได้สูงสุด {amount} บาทต่อครั้ง", { amount: baht(limits.max, 0) })
              : null
        }
      />
      {offStep ? <p className="-mt-1 text-sm text-coral">{t(QR_AMOUNT_RULE)}</p> : null}
      {promoPicker}
      <QrRules
        accepted={accepted}
        setAccepted={(v) => {
          setAccepted(v);
          if (v) setMissing(false);
        }}
        missing={missing}
      />
      <button type="submit" disabled={busy !== null || promoHeld} className="btn btn-lg btn-gold w-full">
        {busy === "qr" ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <QrCode className="size-5" aria-hidden />}
        {/* The amount on the button: one last look before paying. */}
        {ready ? t("ชำระ ฿{amount} ด้วย QR", { amount: value.toLocaleString("en-US") }) : t("ชำระเงินด้วย QR")}
      </button>
      <ul className="flex flex-col gap-1 text-xs text-dust">
        <li>{t("สแกน QR ด้วยแอปธนาคารของบัญชีที่ผูกไว้ เครดิตเข้าอัตโนมัติทันทีที่ชำระสำเร็จ")}</li>
        <li>{t("ฝากได้ครั้งละ ฿{min} ถึง ฿{max}", { min: baht(limits.min, 0), max: baht(limits.max, 0) })}</li>
      </ul>
    </form>
  );
}

/**
 * Follow a QR payment: ask how the deposit stands every few seconds while the page is in view (and
 * at once on coming back to it). Paid: a toast and the fresh state; closed: the fresh state.
 */
function useDepositWatch(deposit: { id: number; amount: number }, slow: boolean, enabled = true) {
  const { t } = useI18n();
  useEffect(() => {
    if (!enabled) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      if (stopped) return;
      if (document.visibilityState === "visible") {
        try {
          const r = await depositStatusAction(deposit.id);
          if (stopped) return;
          if (r.ok && r.data.status !== "awaiting" && r.data.status !== "pending") {
            if (r.data.status === "approved") {
              popup.success({
                key: `deposit-${deposit.id}`,
                title: t("เงินเข้าแล้ว!"),
                amount: `฿${baht(deposit.amount, deposit.amount % 100 === 0 ? 0 : 2)}`,
                message: t("เครดิตกำลังเข้า พร้อมเล่นทุกค่าย"),
                action: { label: t("เข้าเล่นเลย"), href: "/#games" },
              });
            } else toast(t("รายการชำระเงินนี้ปิดแล้ว"));
            await refreshMember();
            return;
          }
        } catch {
          // offline for a moment: ask again next round
        }
      }
      timer = setTimeout(tick, slow ? 10_000 : 3_000);
    };
    timer = setTimeout(tick, 1_500);
    const onVisible = () => {
      if (document.visibilityState !== "visible" || stopped) return;
      clearTimeout(timer);
      timer = setTimeout(tick, 300);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [deposit.id, deposit.amount, slow, enabled, t]);
}

/** A QR deposit waiting for payment on the gateway's page. */
function PendingQr({ deposit, busy, run }: { deposit: NonNullable<Member["pendingDeposit"]>; busy: string | null; run: ReturnType<typeof useRun>["run"] }) {
  const { t, locale } = useI18n();
  const now = useClockSeconds(true);
  const left = now === null ? null : Math.max(0, Math.round(deposit.expiresAt / 1000 - now));
  useDepositWatch(deposit, left === 0);

  function pay() {
    if (deposit.payUrl) {
      window.location.assign(deposit.payUrl);
      return;
    }
    // The gateway gave no page yet (it answered slowly): ask again for this same deposit.
    // The conditions were accepted when this deposit was made.
    void run("pay", () => createGatewayDepositAction({ amount: deposit.amount / 100, promotionId: null, lang: locale, accepted: true }), (r) => window.location.assign(r.data.payUrl));
  }

  if (left === 0) {
    return (
      <div className="flex flex-col gap-3">
        <p role="status" className="rounded-2xl bg-velvet-950 p-3 text-sm leading-relaxed text-pretty text-mist">
          {t("หมดเวลาชำระ ฿{amount} ห้ามโอนเข้ารายการนี้อีก ถ้าโอนไปก่อนหมดเวลา ระบบจะตรวจสอบและเติมเครดิตให้อัตโนมัติ", { amount: baht(deposit.amount, 0) })}
        </p>
        <button type="button" disabled={busy !== null} onClick={() => void run("cancel", () => cancelDepositAction(deposit.id))} className="btn btn-lg btn-gold w-full">
          {busy === "cancel" ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <ArrowDownToLine className="size-5" aria-hidden />}
          {t("สร้างรายการฝากใหม่")}
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3 rounded-2xl bg-velvet-950 py-3 pr-4 pl-4">
        <div>
          <p className="text-sm text-mist">{t("ยอดฝากผ่าน QR")}</p>
          <p className="font-display text-[1.75rem] leading-tight font-bold text-gold-300 tabular-nums">฿{baht(deposit.amount, 0)}</p>
        </div>
        {deposit.logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={deposit.logo} alt="" width={44} height={44} className="size-11 shrink-0 object-contain" />
        ) : (
          <QrCode className="size-10 shrink-0 text-gold-400" aria-hidden />
        )}
      </div>
      {left !== null ? <p className={cx("text-sm", left < 120 ? "text-coral" : "text-mist")}>{t("ชำระภายใน {time}", { time: formatCountdown(left) })}</p> : null}
      <button type="button" disabled={busy !== null} onClick={pay} className="btn btn-lg btn-ruby gloss w-full">
        {busy === "pay" ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <QrCode className="size-5" aria-hidden />}
        {t("ไปหน้าชำระเงิน")}
      </button>
      <p role="status" className="flex items-center gap-2 text-sm text-mist">
        <LoaderCircle className="size-4 shrink-0 animate-spin text-gold-400" aria-hidden />
        {t("รอการชำระเงิน ระบบจะเติมเครดิตให้อัตโนมัติ")}
      </p>
      <ul className="flex flex-col gap-1 text-xs leading-snug text-dust">
        <li className="text-pretty">{t("สแกน QR แล้วยอดจะขึ้นให้เอง ถ้าโอนเองต้องโอนตามยอดที่หน้าชำระเงินแสดงทุกสตางค์ จากบัญชีที่ผูกไว้")}</li>
        <li className="text-pretty">{t("ห้ามโอนซ้ำ และห้ามโอนหลังหมดเวลา")}</li>
      </ul>
      <button type="button" disabled={busy !== null} onClick={() => void run("cancel", () => cancelDepositAction(deposit.id))} className="btn btn-ghost min-h-11 w-full text-sm">
        <X className="size-4" aria-hidden />
        {t("ยกเลิกรายการนี้")}
      </button>
    </div>
  );
}

function PendingDeposit({
  deposit,
  payer,
  busy,
  run,
}: {
  deposit: NonNullable<Member["pendingDeposit"]>;
  /** the member's own linked account, the only one the money may come from */
  payer: Member["bank"];
  busy: string | null;
  run: ReturnType<typeof useRun>["run"];
}) {
  const { t } = useI18n();
  const site = useSiteInfo();
  const now = useClockSeconds(deposit.status === "awaiting");
  const left = now === null ? null : Math.max(0, Math.round(deposit.expiresAt / 1000 - now));
  const [file, setFile] = useState<File | null>(null);
  const inputId = useId();
  // Accounts read from the bank's LINE notifications credit the transfer by themselves: watch for it.
  useDepositWatch(deposit, false, deposit.auto && deposit.status === "awaiting" && left !== 0);
  const { openContact } = useUI();
  const amountId = useId();

  async function copy(text: string, what: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(t("คัดลอก{what}แล้ว", { what: t(what) }));
    } catch {
      toast.error(t("คัดลอกไม่สำเร็จ"));
    }
  }

  if (deposit.status === "pending") {
    return (
      <div role="status" className="flex items-center gap-3 rounded-2xl bg-velvet-950 p-3">
        <LoaderCircle className="size-6 shrink-0 animate-spin text-gold-400" aria-hidden />
        <div>
          <p className="font-semibold text-cream">{t("รอเจ้าหน้าที่ตรวจสอบ ฿{amount}", { amount: baht(deposit.amount) })}</p>
          <p className="text-sm text-mist">{t("เครดิตจะเข้าอัตโนมัติเมื่ออนุมัติ")}</p>
        </div>
      </div>
    );
  }

  if (left === 0) {
    return (
      <div className="flex flex-col gap-3">
        <p role="status" className="rounded-2xl bg-velvet-950 p-3 text-sm text-mist">
          {deposit.auto
            ? t("รายการฝาก ฿{amount} หมดเวลาโอนแล้ว ถ้าโอนไปแล้วไม่เกิน 30 นาที ระบบยังเติมเครดิตให้เอง หรือติดต่อแอดมิน", { amount: baht(deposit.amount) })
            : t("รายการฝาก ฿{amount} หมดเวลาโอนแล้ว ถ้าโอนไปแล้วกรุณาติดต่อแอดมินพร้อมสลิป", { amount: baht(deposit.amount) })}
        </p>
        <button type="button" disabled={busy !== null} onClick={() => void run("cancel", () => cancelDepositAction(deposit.id))} className="btn btn-lg btn-gold w-full">
          {busy === "cancel" ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <ArrowDownToLine className="size-5" aria-hidden />}
          {t("สร้างรายการฝากใหม่")}
        </button>
      </div>
    );
  }

  const bank = deposit.bank;
  const amountText = (deposit.amount / 100).toFixed(2);
  const slipRequired = !!site?.wallet.slipRequired;
  const needSlip = slipRequired && !deposit.hasSlip;
  // Tell the staff, with a slip first when the back office asks for one: the way for accounts staff check by hand.
  const slipSection = (
    <>
        {slipRequired ? (
          <div className="flex flex-col gap-2">
            <label htmlFor={inputId} className="btn btn-outline min-h-11 w-full cursor-pointer text-sm">
              <ImageUp className="size-4" aria-hidden />
              {deposit.hasSlip ? t("เปลี่ยนรูปสลิป") : file ? file.name : t("เลือกรูปสลิปการโอน")}
            </label>
            <input id={inputId} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            {file ? (
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => {
                  const form = new FormData();
                  form.set("depositId", String(deposit.id));
                  form.set("slip", file);
                  void run("slip", () => uploadSlipAction(form), () => setFile(null));
                }}
                className="btn btn-gold min-h-11 w-full text-sm"
              >
                {busy === "slip" ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <ImageUp className="size-4" aria-hidden />}
                {t("อัปโหลดสลิป")}
              </button>
            ) : null}
            {deposit.hasSlip ? (
              <p className="flex items-center gap-1.5 text-sm text-jade">
                <Check className="size-4" aria-hidden />
                {t("แนบสลิปแล้ว")}
              </p>
            ) : null}
          </div>
        ) : null}

        <button
          type="button"
          disabled={busy !== null || needSlip}
          onClick={() =>
            void run(
              "confirm",
              () => confirmDepositAction(deposit.id),
              undefined,
              () => ({
                tone: "info",
                title: t("แจ้งโอนแล้ว"),
                amount: `฿${amountText}`,
                message: t("รอเจ้าหน้าที่ตรวจสอบ เครดิตจะเข้าอัตโนมัติเมื่ออนุมัติ"),
              }),
            )
          }
          className="btn btn-lg btn-ruby gloss w-full"
        >
          {busy === "confirm" ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <Check className="size-5" aria-hidden />}
          {t("ฉันโอนแล้ว แจ้งเจ้าหน้าที่")}
        </button>
        {needSlip ? <p className="-mt-1 text-center text-xs text-dust">{t("แนบสลิปการโอนก่อนกดยืนยัน")}</p> : null}
    </>
  );
  return (
    <div className="flex flex-col gap-3">
      {bank ? <TransferTo bank={bank} onCopy={() => copy(accountDigits(bank.account), "เลขบัญชี")} /> : null}
      <section aria-labelledby={amountId} className="flex flex-col gap-1.5">
        <h3 id={amountId} className="text-sm text-mist">
          {t("ยอดที่ต้องโอน")}
        </h3>
        <div className="flex items-center justify-between gap-2 rounded-2xl bg-velvet-950 py-2 pr-1 pl-4">
          <span className="font-display text-[1.75rem] font-bold text-gold-300 tabular-nums">฿{baht(deposit.amount)}</span>
          <button type="button" onClick={() => copy(amountText, "ยอดเงิน")} className="btn btn-ghost min-h-11 text-sm">
            <Copy className="size-4" aria-hidden />
            {t("คัดลอก")}
          </button>
        </div>
        <p className="text-sm text-mist text-pretty">
          {deposit.auto ? t("โอนยอดนี้ให้ตรงทุกสตางค์ ระบบเติมเครดิตให้อัตโนมัติ ไม่ต้องแนบสลิป") : t("โอนยอดนี้ให้ตรงทุกสตางค์ เพื่อให้ตรวจสอบได้เร็ว")}
        </p>
      </section>
      <SenderRule payer={payer} />
      {left !== null ? (
        <p className={cx("text-sm", left < 120 ? "text-coral" : "text-mist")}>{t("โอนภายใน {time}", { time: formatCountdown(left) })}</p>
      ) : null}

      {deposit.auto ? (
        <>
          <p role="status" className="flex items-center gap-2.5 rounded-2xl bg-velvet-950 p-3 text-sm text-mist">
            <LoaderCircle className="size-4 shrink-0 animate-spin text-gold-400" aria-hidden />
            {t("รอเงินเข้า เครดิตจะเข้าเองภายในไม่กี่วินาทีหลังโอน")}
          </p>
          {/* Credited from LINE, so no slip: a transfer that doesn't arrive is for staff to look into, in a chat (the contact sheet) */}
          <button type="button" onClick={openContact} className="btn btn-ghost min-h-11 w-full text-sm">
            {t("โอนแล้วแต่เครดิตไม่เข้า? ติดต่อเจ้าหน้าที่")}
          </button>
        </>
      ) : (
        slipSection
      )}
      <button type="button" disabled={busy !== null} onClick={() => void run("cancel", () => cancelDepositAction(deposit.id))} className="btn btn-ghost min-h-11 w-full text-sm">
        <X className="size-4" aria-hidden />
        {t("ยกเลิกรายการนี้")}
      </button>
    </div>
  );
}

/**
 * Where the money goes: the bank, the account holder, and the number large enough to read across into a
 * banking app, with one tap to copy it (digits only, as banking apps take it). `wallet`: a TrueMoney Wallet,
 * numbered by its phone.
 */
function TransferTo({ bank, onCopy, wallet = false }: { bank: { bank: string; account: string; name: string }; onCopy: () => void; wallet?: boolean }) {
  const { t } = useI18n();
  const headingId = useId();
  const Icon = wallet ? Wallet : Landmark;
  return (
    <section aria-labelledby={headingId} className="rounded-2xl border border-velvet-700 bg-velvet-950 p-3">
      <h3 id={headingId} className="flex items-center gap-2 text-[0.9375rem] font-semibold text-cream">
        <Icon className="size-5 text-gold-400" aria-hidden />
        {t(wallet ? "โอนเข้าวอลเล็ทนี้" : "โอนเข้าบัญชีนี้")}
      </h3>
      <div className="mt-3 flex items-center gap-3">
        <BankLogo code={bank.bank} size={40} />
        <div className="min-w-0 text-sm leading-snug">
          <p className="font-semibold text-cream">{t(BANK_NAMES[bank.bank] ?? bank.bank)}</p>
          <p className="text-mist">
            {t("ชื่อบัญชี")}{" "}
            {/* A name wraps between its words only: Thai line breaking would split a word it does not know. */}
            <span className="font-semibold text-cream">
              {bank.name.split(/\s+/).map((word, i) => (
                <Fragment key={i}>
                  {i > 0 ? " " : null}
                  <span className="whitespace-nowrap">{word}</span>
                </Fragment>
              ))}
            </span>
          </p>
        </div>
      </div>
      <p className="mt-3 text-sm text-mist">{t(wallet ? "เบอร์วอลเล็ท" : "เลขบัญชี")}</p>
      <p className="font-display text-[1.625rem] leading-tight font-bold tracking-wide text-cream tabular-nums">
        {wallet ? phoneText(bank.account) : formatAccountNo(bank.account)}
      </p>
      <button type="button" onClick={onCopy} className="btn btn-outline mt-3 min-h-11 w-full text-sm">
        <Copy className="size-4" aria-hidden />
        {t(wallet ? "คัดลอกเบอร์วอลเล็ท" : "คัดลอกเลขบัญชี")}
      </button>
    </section>
  );
}

/** The money must come from the member's own registered account: which one that is, and what happens otherwise. */
function SenderRule({ payer }: { payer: Member["bank"] }) {
  const { t } = useI18n();
  return (
    <div className="flex gap-2.5 rounded-2xl border border-coral/45 bg-coral/10 p-3 text-sm leading-snug">
      <TriangleAlert className="mt-0.5 size-5 shrink-0 text-coral" aria-hidden />
      <div className="flex min-w-0 flex-col gap-1.5">
        <p className="font-semibold text-cream text-pretty">{t("เลขบัญชีที่โอนมาต้องตรงกับบัญชีที่สมัครไว้เท่านั้น")}</p>
        {payer ? (
          <p className="flex items-center gap-2 text-cream">
            <BankLogo code={payer.code} size={20} />
            <span className="min-w-0">{t("บัญชีของคุณ: {bank} {account}", { bank: t(BANK_SHORT[payer.code] ?? payer.code), account: payer.account })}</span>
          </p>
        ) : null}
        <p className="text-mist text-pretty">{t("ถ้าโอนจากบัญชีอื่น เครดิตอาจไม่เข้า และต้องรอเจ้าหน้าที่ตรวจสอบ")}</p>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- withdraw */

/**
 * Pussy888 and 918Kiss keep their own credit, which cannot be withdrawn from there: for a member with an
 * account in either, a reminder to move it back to the main balance first, one tap away.
 */
function GameCreditNote({ member }: { member: Member }) {
  const { t } = useI18n();
  const { openTransfer } = useUI();
  const games = member.transfer.games.filter((g) => g.ready && g.account);
  if (games.length === 0) return null;
  return (
    <div className="mb-3 rounded-2xl border border-velvet-700 bg-velvet-950 px-3 py-2.5 text-sm text-mist">
      <p className="text-pretty">{t("เครดิตใน {games} ถอนตรงไม่ได้ โยกออกมาที่กระเป๋าหลักก่อน แล้วค่อยถอน", { games: games.map((g) => TRANSFER_GAME_NAME[g.product]).join(" / ") })}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {games.map((g) => (
          <button key={g.product} type="button" aria-haspopup="dialog" onClick={() => openTransfer(g.product, "out")} className="btn btn-outline min-h-10 px-3 text-sm">
            <ArrowUpFromLine className="size-4" aria-hidden />
            {t("โยกออกจาก {game}", { game: TRANSFER_GAME_NAME[g.product] })}
          </button>
        ))}
      </div>
    </div>
  );
}

function WithdrawCard({ member }: { member: Member }) {
  const { t, locale, href } = useI18n();
  const withdrawErrorId = useId();
  const shortDate = new Intl.DateTimeFormat(locale === "th" ? "th-TH" : locale, { day: "numeric", month: "short" });
  const site = useSiteInfo();
  const { busy, run } = useRun();
  const [amount, setAmount] = useState("");
  const wallet = site?.wallet;
  const value = Number(amount);
  // What the member holds right now (the server has the last word).
  const available: number | null = totalBalance(member);
  const timesLeft = wallet ? Math.max(0, wallet.withdrawPerDay - member.withdrawalsToday) : 1;
  const amountError =
    amount === "" || !wallet
      ? null
      : value * 100 < wallet.withdrawMin
        ? t("ถอนขั้นต่ำ {amount} บาท", { amount: baht(wallet.withdrawMin, 0) })
        : value * 100 > wallet.withdrawMax
          ? t("ถอนได้สูงสุด {amount} บาทต่อครั้ง", { amount: baht(wallet.withdrawMax, 0) })
          : available !== null && value * 100 > available
            ? t("ยอดเงินไม่พอ (มี ฿{amount})", { amount: baht(available) })
            : null;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!Number.isInteger(value) || value <= 0) {
      toast.error(t("กรอกจำนวนเงินเป็นบาทเต็ม"));
      return;
    }
    if (amountError) {
      toast.error(amountError);
      return;
    }
    void run(
      "withdraw",
      () => withdrawAction({ amount: value }),
      () => setAmount(""),
      () => ({
        tone: "info",
        title: t("ส่งคำขอถอนแล้ว"),
        amount: `฿${value.toLocaleString("en-US")}`,
        message: t("รอเจ้าหน้าที่โอนเข้าบัญชีของคุณ ระบบจะแจ้งทันทีเมื่อโอนเสร็จ"),
      }),
    );
  }

  return (
    <Panel>
      {member.withdrawalsPending > 0 ? (
        <p role="status" className="mb-3 flex items-center gap-2 rounded-2xl bg-velvet-950 px-3 py-2.5 text-sm text-mist">
          <LoaderCircle className="size-4 shrink-0 animate-spin text-gold-400" aria-hidden />
          {t("รายการถอน {n} รายการกำลังดำเนินการ แจ้งให้ทราบทันทีเมื่อโอนแล้ว", { n: member.withdrawalsPending })}
        </p>
      ) : null}
      <GameCreditNote member={member} />
      {member.guard?.cap ? <CapNote cap={member.guard.cap} available={available} /> : null}
      {member.turnoverRequired > 0 ? (
        // Why a withdrawal may be refused, where the member is about to ask for one, and which bonuses it comes from
        <div className="mb-3 rounded-2xl border border-gold-700 bg-velvet-950 px-3 py-2.5 text-sm leading-relaxed text-mist">
          <p>{t("ต้องทำยอดเล่นอีก ฿{amount} จากโบนัสก่อนถอนเงิน (อัปเดตจากรายงานของแต่ละค่ายทุก 10 นาที)", { amount: baht(member.turnoverRequired) })}</p>
          <Link href={href("/help#turnover")} className="mt-1 inline-flex min-h-8 items-center text-xs font-semibold text-gold-300 underline underline-offset-4 hover:text-gold-200">
            {t("เทิร์นคืออะไร คิดยังไง")}
          </Link>
          {member.turnoverFrom.length > 0 ? (
            <>
              <p className="mt-1.5 text-xs text-dust">{t("เงื่อนไขมาจากโบนัสที่รับล่าสุด")}</p>
              <ul className="mt-1 flex flex-col gap-0.5 text-xs">
                {member.turnoverFrom.map((b) => (
                  <li key={`${b.kind}-${b.at}`} className="flex justify-between gap-2">
                    <span className="min-w-0 truncate">
                      {t(KIND_LABEL[b.kind] ?? b.kind)}
                      {b.note ? ` · ${t(b.note)}` : ""}
                    </span>
                    <span className="shrink-0 tabular-nums">
                      ฿{baht(b.amount, 0)} · {shortDate.format(new Date(b.at))}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </div>
      ) : null}
      {member.bank && member.guard?.cap ? (
        <WithdrawAllForm member={member} bank={member.bank} capLeft={member.guard.cap.left} timesLeft={timesLeft} />
      ) : member.bank ? (
        <form onSubmit={submit} className="flex flex-col gap-3">
          <PayoutAccount bank={member.bank} />
          <label className="block">
            <span className="mb-1.5 block text-[0.9375rem] font-medium text-cream">{t("จำนวนเงินที่ถอน (บาท)")}</span>
            <input
              inputMode="numeric"
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 7))}
              placeholder={wallet ? t("ขั้นต่ำ {min} บาท", { min: baht(wallet.withdrawMin, 0) }) : "100"}
              aria-invalid={amountError ? true : undefined}
              aria-describedby={amountError ? withdrawErrorId : undefined}
              className="field-input text-lg tabular-nums"
            />
            {amountError ? (
              <span id={withdrawErrorId} className="mt-1.5 block text-sm text-coral">
                {amountError}
              </span>
            ) : null}
          </label>
          {wallet ? (
            <p className={cx("-mt-1 text-sm", timesLeft > 0 ? "text-mist" : "text-coral")}>
              {timesLeft > 0 ? t("วันนี้ถอนได้อีก {n} ครั้ง", { n: timesLeft }) : t("ถอนได้วันละ {n} ครั้ง", { n: wallet.withdrawPerDay })}
            </p>
          ) : null}
          <button type="submit" disabled={busy !== null || !!amountError || timesLeft <= 0} className="btn btn-lg btn-outline w-full">
            {busy === "withdraw" ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <ArrowUpFromLine className="size-5" aria-hidden />}
            {t("ถอนเงิน")}
          </button>
          <ul className="flex flex-col gap-1 text-xs text-dust">
            <li>{t("ออกจากหน้าเล่นที่เปิดค้างไว้ก่อนกดถอน เพื่อให้ดึงเครดิตกลับมาได้ครบ")}</li>
            {wallet ? <li>{t("ถอนได้ครั้งละ ฿{min} ถึง ฿{max} วันละ {n} ครั้ง", { min: baht(wallet.withdrawMin, 0), max: baht(wallet.withdrawMax, 0), n: wallet.withdrawPerDay })}</li> : null}
            <li>{t("เงินโอนเข้าบัญชีที่ผูกไว้เท่านั้น ต้องการเปลี่ยนบัญชีกรุณาติดต่อแอดมิน")}</li>
          </ul>
        </form>
      ) : (
        <BankForm />
      )}
    </Panel>
  );
}

/** The account a withdrawal is paid to. */
function PayoutAccount({ bank }: { bank: NonNullable<Member["bank"]> }) {
  const { t } = useI18n();
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-velvet-950 p-3 text-sm">
      <BankLogo code={bank.code} size={36} />
      <div className="min-w-0">
        <p className="font-semibold text-cream">{t(BANK_NAMES[bank.code] ?? bank.code)}</p>
        <p className="text-mist tabular-nums">
          {bank.account} · {bank.name}
        </p>
      </div>
    </div>
  );
}

/** The withdrawal cap (อั้นถอน) of the condition the member is under, and what a withdrawal now would cut. */
function CapNote({ cap, available }: { cap: { total: number; left: number }; available: number }) {
  const { t } = useI18n();
  const cut = Math.max(0, available - cap.left);
  return (
    <div role="status" className="mb-3 rounded-2xl border border-gold-700 bg-velvet-950 px-3 py-2.5 text-sm leading-relaxed text-mist">
      <p className="text-pretty">{t("อั้นถอน: ถอนได้สูงสุดอีก ฿{amount} จากโบนัสที่รับ ระหว่างนี้ถอนได้แบบถอนทั้งหมดเท่านั้น", { amount: baht(cap.left) })}</p>
      {cut > 0 ? <p className="mt-1 text-coral text-pretty">{t("ยอดที่เกิน ฿{amount} จะถูกตัดทิ้งเมื่อกดถอน", { amount: baht(cut) })}</p> : null}
    </div>
  );
}

/**
 * Withdraw everything, for a member under a withdrawal cap (อั้นถอน): nothing to type. The card shows what goes (in
 * whole baht: the satang stay) and what is cut above the room the cap leaves, the same reckoning the server makes
 * (lib/withdraw withdrawUnderCap); the server works it out again as the request is made, within the maximum per
 * withdrawal and the VIP level's day (the rest then waits for the next withdrawal). The cut is gone for good, so the
 * member says yes first. Credit in Pussy888 or 918Kiss holds it back until moved to the main wallet.
 */
function WithdrawAllForm({ member, bank, capLeft, timesLeft }: { member: Member; bank: NonNullable<Member["bank"]>; capLeft: number; timesLeft: number }) {
  const { t } = useI18n();
  const site = useSiteInfo();
  const { busy, run } = useRun();
  const wallet = site?.wallet;
  const available = totalBalance(member);
  const take = wallet ? withdrawUnderCap(available, capLeft, { min: wallet.withdrawMin, max: wallet.withdrawMax }) : null;
  const cut = Math.max(0, available - capLeft);
  const dust = available - cut - withdrawableUnits(available - cut);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!take?.ok) return;
    if (cut > 0 && !window.confirm(t("ถอน ฿{amount} และตัดยอดที่เกินอั้นถอน ฿{cut} ทิ้ง ยืนยันหรือไม่", { amount: baht(take.units), cut: baht(cut) }))) return;
    void run("withdraw", () => withdrawAllAction(), undefined, (ok) => ({
      tone: "info",
      title: t("ส่งคำขอถอนแล้ว"),
      amount: `฿${baht(ok.data.amount)}`,
      message:
        ok.data.cut > 0
          ? ok.data.capped
            ? t("รอเจ้าหน้าที่โอนเข้าบัญชีของคุณ ตัดยอดที่เกินอั้นถอน ฿{cut} แล้ว ยอดที่เหลือถอนได้ครั้งถัดไป", { cut: baht(ok.data.cut) })
            : t("รอเจ้าหน้าที่โอนเข้าบัญชีของคุณ ตัดยอดที่เกินอั้นถอน ฿{cut} แล้ว", { cut: baht(ok.data.cut) })
          : ok.data.capped
            ? t("รอเจ้าหน้าที่โอนเข้าบัญชีของคุณ ยอดที่เหลือถอนได้ครั้งถัดไป")
            : t("รอเจ้าหน้าที่โอนเข้าบัญชีของคุณ ระบบจะแจ้งทันทีเมื่อโอนเสร็จ"),
    }));
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <PayoutAccount bank={bank} />
      <div className="rounded-2xl border border-velvet-700 bg-velvet-950 p-3">
        <p className="text-sm text-mist">{t("ถอนทั้งหมด")}</p>
        {take?.ok ? (
          <>
            <p className="mt-0.5 text-2xl font-semibold text-cream tabular-nums">{`฿${baht(take.units)}`}</p>
            {take.capped === "max" ? <p className="mt-1.5 text-sm text-gold-300 text-pretty">{t("ครั้งนี้ถอนได้สูงสุด ฿{amount} ยอดที่เหลือถอนครั้งถัดไป", { amount: baht(take.units) })}</p> : null}
            {dust > 0 ? <p className="mt-1 text-xs text-dust text-pretty">{t("เศษ ฿{amount} ที่ไม่ถึง 1 บาท ไม่ถอน จะอยู่ในกระเป๋าต่อ", { amount: baht(dust) })}</p> : null}
          </>
        ) : take && take.short === "cap" && wallet ? (
          // The cap leaves less than the minimum: nothing can be withdrawn (nor cut) until the condition ends.
          <p className="mt-1 text-sm text-coral text-pretty">
            {t("อั้นถอนเหลือให้ถอนอีก ฿{room} น้อยกว่าขั้นต่ำการถอน ฿{min}", { room: baht(capLeft), min: baht(withdrawLeast(wallet.withdrawMin), 0) })}
          </p>
        ) : wallet ? (
          <p className="mt-1 text-sm text-coral text-pretty">{t("ยอดไม่พอถอน ต้องมีอย่างน้อย ฿{amount} จึงจะถอนได้", { amount: baht(withdrawLeast(wallet.withdrawMin), 0) })}</p>
        ) : null}
      </div>
      {wallet ? (
        <p className={cx("-mt-1 text-sm", timesLeft > 0 ? "text-mist" : "text-coral")}>
          {timesLeft > 0 ? t("วันนี้ถอนได้อีก {n} ครั้ง", { n: timesLeft }) : t("ถอนได้วันละ {n} ครั้ง", { n: wallet.withdrawPerDay })}
        </p>
      ) : null}
      <button type="submit" disabled={busy !== null || !take?.ok || timesLeft <= 0} className="btn btn-lg btn-outline w-full">
        {busy === "withdraw" ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <ArrowUpFromLine className="size-5" aria-hidden />}
        {t("ถอนทั้งหมด")}
      </button>
      <ul className="flex flex-col gap-1 text-xs text-dust">
        <li>{t("ออกจากหน้าเล่นที่เปิดค้างไว้ และโยกเครดิตจาก Pussy888 / 918Kiss กลับกระเป๋าหลักก่อนกดถอน")}</li>
        {wallet ? <li>{t("ถอนได้ครั้งละ ฿{min} ถึง ฿{max} วันละ {n} ครั้ง", { min: baht(wallet.withdrawMin, 0), max: baht(wallet.withdrawMax, 0), n: wallet.withdrawPerDay })}</li> : null}
        <li>{t("เงินโอนเข้าบัญชีที่ผูกไว้เท่านั้น ต้องการเปลี่ยนบัญชีกรุณาติดต่อแอดมิน")}</li>
      </ul>
    </form>
  );
}

/** The banks staff switched on, as logo tiles (real radio buttons: arrow keys move between them). */
function BankPicker({ value, onChange, error }: { value: string; onChange: (code: string) => void; error?: string | null }) {
  const { t } = useI18n();
  const site = useSiteInfo();
  const name = useId();
  const codes = site?.banks ?? BANKS.map((b) => b.code);
  return (
    <fieldset>
      <legend className="mb-1.5 block text-[0.9375rem] font-medium text-cream">{t("ธนาคาร")}</legend>
      <div className="grid grid-cols-4 gap-2">
        {codes.map((code) => (
          <label
            key={code}
            className="group relative flex min-h-[5.5rem] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-velvet-700 bg-velvet-950 px-1 py-2 text-center transition-colors has-checked:border-gold-400 has-checked:bg-velvet-800 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-gold-300"
          >
            <input type="radio" name={name} value={code} checked={value === code} onChange={() => onChange(code)} className="sr-only" />
            <Check className="absolute top-1.5 right-1.5 hidden size-3.5 text-gold-400 group-has-checked:block" aria-hidden />
            <BankLogo code={code} size={36} />
            <span className="text-[0.75rem] leading-tight text-balance text-mist group-has-checked:text-cream">{t(BANK_SHORT[code] ?? code)}</span>
          </label>
        ))}
      </div>
      {value ? <p className="mt-2 text-sm text-mist">{t(BANK_NAMES[value] ?? value)}</p> : null}
      {error ? (
        <p role="alert" className="mt-2 text-sm text-coral">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

function BankForm({ intro }: { intro?: string }) {
  const { t } = useI18n();
  const { busy, run } = useRun();
  const [bankCode, setBankCode] = useState("");
  const [account, setAccount] = useState("");
  const [name, setName] = useState("");
  const [tried, setTried] = useState(false);
  const ids = { account: useId(), name: useId() };
  const trimmed = name.trim().replace(/\s+/g, " ");
  // The rules the server checks too, shown under each field once the member has tried.
  const errors = {
    bank: bankCode ? null : t("เลือกธนาคาร"),
    account: account.length >= 10 && account.length <= 15 ? null : t("เลขบัญชีต้องเป็นตัวเลข 10 ถึง 15 หลัก"),
    name: trimmed.length >= 4 && trimmed.includes(" ") ? null : t("กรอกชื่อและนามสกุลตามบัญชีธนาคาร"),
  };
  const show = (field: keyof typeof errors) => (tried ? errors[field] : null);
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (errors.bank || errors.account || errors.name) {
          toast.error(errors.bank ?? errors.account ?? errors.name ?? "");
          if (!errors.bank) document.getElementById(errors.account ? ids.account : ids.name)?.focus();
          return;
        }
        void run("bank", () => setBankAction({ bankCode, account, name: trimmed }), undefined, () => ({
          tone: "success",
          mood: "love",
          title: t("ผูกบัญชีรับเงินแล้ว"),
          message: t("ฝากและถอนผ่านบัญชีนี้ได้เลย"),
        }));
      }}
      className="flex flex-col gap-3"
    >
      <p className="text-sm text-mist">{intro ?? t("ผูกบัญชีธนาคารที่จะรับเงินถอน ชื่อบัญชีต้องตรงกับชื่อของคุณ ตั้งได้ครั้งเดียว")}</p>
      <BankPicker value={bankCode} onChange={setBankCode} error={show("bank")} />
      <label className="block">
        <span className="mb-1.5 block text-[0.9375rem] font-medium text-cream">{t("เลขบัญชี")}</span>
        <input
          id={ids.account}
          inputMode="numeric"
          value={account}
          onChange={(e) => setAccount(e.target.value.replace(/\D/g, "").slice(0, 15))}
          aria-invalid={show("account") ? true : undefined}
          aria-describedby={show("account") ? `${ids.account}-error` : undefined}
          className="field-input tabular-nums"
        />
        {show("account") ? (
          <span id={`${ids.account}-error`} className="mt-1.5 block text-sm text-coral">
            {show("account")}
          </span>
        ) : null}
      </label>
      <label className="block">
        <span className="mb-1.5 block text-[0.9375rem] font-medium text-cream">{t("ชื่อ-นามสกุลตามบัญชี")}</span>
        <input
          id={ids.name}
          value={name}
          onChange={(e) => setName(e.target.value.slice(0, 100))}
          autoComplete="name"
          aria-invalid={show("name") ? true : undefined}
          aria-describedby={show("name") ? `${ids.name}-error` : undefined}
          className="field-input"
        />
        {show("name") ? (
          <span id={`${ids.name}-error`} className="mt-1.5 block text-sm text-coral">
            {show("name")}
          </span>
        ) : null}
      </label>
      <button type="submit" disabled={busy !== null} className="btn btn-lg btn-gold w-full">
        {busy === "bank" ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <Landmark className="size-5" aria-hidden />}
        {t("บันทึกบัญชีรับเงิน")}
      </button>
    </form>
  );
}

/* ---------------------------------------------------------------- rewards */

function RewardsCard({ member }: { member: Member }) {
  const { t } = useI18n();
  const site = useSiteInfo();
  // While VIP levels are on, the member's level sets the cashback rate.
  const tier = useTier(member);
  const cashbackBp = tier ? tier.tier.cashbackBp : (site?.rewards.cashbackBp ?? 0);
  const { busy, run } = useRun();
  const [code, setCode] = useState("");
  return (
    <Panel>
      <div className="mb-3 rounded-2xl bg-velvet-950 px-3 py-2.5 text-sm">
        <p className="flex items-center justify-between">
          <span className="text-mist">{t("แต้มสะสม")}</span>
          <span className="font-semibold text-gold-300 tabular-nums">{member.points.toLocaleString("en-US")}</span>
        </p>
        {site?.points.enabled && site.points.every > 0 && site.points.points > 0 ? (
          <p className="mt-1 text-xs text-dust">
            {t("ฝากทุก ฿{amount} ได้ {n} แต้ม ใช้หมุนกงล้อหรือแลกเป็นเครดิตได้ที่หน้าแรก", { amount: formatMoney(site.points.every / 100, 0), n: site.points.points })}
          </p>
        ) : null}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-2xl bg-velvet-950 p-3">
          <p className="text-xs text-dust">{t("คืนยอดเสียรายสัปดาห์")}</p>
          <p className="mt-0.5 text-lg font-semibold text-cream tabular-nums">฿{baht(member.cashback)}</p>
          <button type="button" disabled={busy !== null || member.cashback < 100} onClick={() =>
              void run("cashback", () => claimAction("cashback"), undefined, (r) => ({
                tone: "reward",
                title: t("รับยอดเงินคืนแล้ว"),
                amount: `฿${r.vars?.amount ?? ""}`,
                message: t("เครดิตเข้าแล้ว พร้อมเล่นทุกค่าย"),
                action: { label: t("เข้าเล่นเลย"), href: "/#games" },
              }))
            } className="btn btn-gold mt-2 min-h-11 w-full text-sm">
            {busy === "cashback" ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : null}
            {t("รับเป็นเครดิต")}
          </button>
        </div>
        <div className="rounded-2xl bg-velvet-950 p-3">
          <p className="text-xs text-dust">{t("ค่าแนะนำเพื่อน")}</p>
          <p className="mt-0.5 text-lg font-semibold text-cream tabular-nums">฿{baht(member.affiliate)}</p>
          <button type="button" disabled={busy !== null || member.affiliate < 100} onClick={() =>
              void run("affiliate", () => claimAction("affiliate"), undefined, (r) => ({
                tone: "reward",
                title: t("รับค่าแนะนำแล้ว"),
                amount: `฿${r.vars?.amount ?? ""}`,
                message: t("เครดิตเข้าแล้ว พร้อมเล่นทุกค่าย"),
                action: { label: t("เข้าเล่นเลย"), href: "/#games" },
              }))
            } className="btn btn-gold mt-2 min-h-11 w-full text-sm">
            {busy === "affiliate" ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : null}
            {t("รับเป็นเครดิต")}
          </button>
        </div>
      </div>
      {cashbackBp > 0 ? (
        <p className="mt-2 text-xs text-dust">{t("คืน {pct}% ของยอดเสียสุทธิทุกสัปดาห์ (จันทร์ถึงอาทิตย์) จ่ายหลังจบสัปดาห์", { pct: cashbackBp / 100 })}</p>
      ) : null}
      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void run("voucher", () => voucherAction(code), () => setCode(""), (r) => ({
            tone: "reward",
            mood: "wow",
            title: t("ใช้คูปองสำเร็จ"),
            amount: `฿${r.vars?.amount ?? ""}`,
            message: t("เครดิตเข้าแล้ว พร้อมเล่นทุกค่าย"),
            action: { label: t("เข้าเล่นเลย"), href: "/#games" },
          }));
        }}
      >
        <label className="sr-only" htmlFor="voucher-code">
          {t("รหัสคูปอง")}
        </label>
        <input id="voucher-code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 20))} placeholder={t("รหัสคูปอง")} className="field-input min-w-0 flex-1 uppercase" />
        <button type="submit" disabled={busy !== null || code.length < 4} className="btn btn-outline min-h-11 shrink-0 px-4 text-sm">
          {busy === "voucher" ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Ticket className="size-4" aria-hidden />}
          {t("ใช้คูปอง")}
        </button>
      </form>
    </Panel>
  );
}

/* ---------------------------------------------------------------- what a bonus came from */

const KIND_LABEL: Record<string, string> = {
  deposit: "ฝากเงิน",
  withdraw: "ถอนเงิน",
  bonus: "โบนัสโปรโมชั่น",
  voucher: "คูปอง",
  adjust: "ปรับยอดโดยเจ้าหน้าที่",
  game: "รางวัลกิจกรรม",
  level_bonus: "โบนัสเลื่อนระดับ VIP",
  cashback_claim: "รับยอดเงินคืน",
  aff_transfer: "รับค่าแนะนำเพื่อน",
  "cashback:cashback_earn": "คืนยอดเสีย",
  "affiliate:aff_earn": "ค่าแนะนำเพื่อน",
};

/* ---------------------------------------------------------------- password */

/** The member's birthday for the birthday promotions: entered once, after which only staff change it. */
function BirthdayCard({ member }: { member: Member }) {
  const { t, locale } = useI18n();
  const { busy, run } = useRun();
  const [date, setDate] = useState("");
  const [today] = useState(() => new Date());
  // The youngest a member may be: 18 today (the server checks it again)
  const latest = new Date(Date.UTC(today.getFullYear() - 18, today.getMonth(), today.getDate())).toISOString().slice(0, 10);
  const shown = member.birthday
    ? new Intl.DateTimeFormat(locale === "th" ? "th-TH" : locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${member.birthday.date}T00:00:00Z`))
    : null;
  return (
    <Card icon={<Cake className="size-5" aria-hidden />} title={t("วันเกิด")}>
      {shown ? (
        <div className="flex flex-col gap-1">
          <p className="font-display text-lg text-cream">{shown}</p>
          <p className="text-xs text-dust">{t("ใช้รับโปรวันเกิด ถ้าต้องการแก้ กรุณาติดต่อแอดมิน")}</p>
        </div>
      ) : (
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void run("birthday", () => setBirthdayAction({ date }), undefined, () => ({
              tone: "success",
              mood: "happy",
              title: t("บันทึกวันเกิดแล้ว"),
              message: t("รับโปรวันเกิดได้เมื่อกรอกไว้ล่วงหน้าอย่างน้อย 30 วัน"),
            }));
          }}
        >
          <label className="flex flex-col gap-1.5 text-sm text-mist">
            {t("วัน เดือน ปีเกิด")}
            <input type="date" value={date} max={latest} min="1900-01-01" onChange={(e) => setDate(e.target.value)} className="field-input tabular-nums" required />
          </label>
          <button type="submit" disabled={busy !== null || !date} className="btn btn-outline min-h-11 w-full text-sm">
            {busy === "birthday" ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : null}
            {t("บันทึกวันเกิด")}
          </button>
          <p className="text-xs text-dust">{t("ใช้รับโปรวันเกิด กรอกได้ครั้งเดียว ตรวจให้ถูกต้องก่อนบันทึก และต้องกรอกไว้ล่วงหน้าอย่างน้อย 30 วันก่อนวันเกิด")}</p>
        </form>
      )}
    </Card>
  );
}

function PasswordCard() {
  const { t } = useI18n();
  const { busy, run } = useRun();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  return (
    <Card icon={<KeyRound className="size-5" aria-hidden />} title={t("เปลี่ยนรหัสผ่านเว็บ")}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void run("password", () => changePasswordAction({ current, next }), () => {
            setCurrent("");
            setNext("");
          }, () => ({ tone: "success", mood: "happy", title: t("เปลี่ยนรหัสผ่านแล้ว"), message: t("ครั้งหน้าเข้าสู่ระบบด้วยรหัสผ่านใหม่") }));
        }}
      >
        <input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} placeholder={t("รหัสผ่านปัจจุบัน")} className="field-input" aria-label={t("รหัสผ่านปัจจุบัน")} />
        <input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} placeholder={t("รหัสผ่านใหม่ อย่างน้อย 4 ตัวอักษร")} className="field-input" aria-label={t("รหัสผ่านใหม่")} />
        <button type="submit" disabled={busy !== null || !current || next.length < 4} className="btn btn-outline min-h-11 w-full text-sm">
          {busy === "password" ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : null}
          {t("บันทึกรหัสผ่านใหม่")}
        </button>
        <p className="text-xs text-dust">{t("รหัสผ่านนี้ใช้เข้าเว็บ ทุกค่ายเปิดผ่านเว็บได้เลยโดยไม่ต้องใช้รหัสอื่น")}</p>
      </form>
    </Card>
  );
}
