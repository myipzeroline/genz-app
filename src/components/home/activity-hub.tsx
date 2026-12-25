"use client";

import { Check } from "lucide-react";
import type { ArtName } from "@/lib/theme-art";
import { ArtImage } from "@/lib/theme-art-context";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useI18n } from "@/i18n/client";
import { cx, formatMoney } from "@/lib/format";
import { useTier } from "@/lib/levels";
import { useSiteInfo } from "@/lib/site-info";
import { useAppState } from "@/lib/store";
import { useReducedMotion } from "@/lib/motion";
import { useClockSeconds } from "@/lib/time";
import type { TournamentBoard as Board } from "@/server/public";
import { DEFAULT_ACTIVITIES, missionProgress } from "@/server/rules/activities";
import { GameIcon, type GameIconName } from "../game-icon";
import { SectionHeading } from "../section-heading";
import { Sheet } from "../sheet";
import { DailyCheckin } from "./daily-checkin";
import { DailyMissions } from "./daily-missions";
import { LuckyWheel } from "./lucky-wheel";
import { PointShop } from "./point-shop";
import { ReferralCard } from "./referral-card";
import { TournamentBoard } from "./tournament-board";
import { VipLadder } from "./vip-ladder";

/*
 * The activities hub: every running activity as a card on one board, like a game's event center. Each card
 * says where the member stands right now (a spin to take, today's check-in, missions done, points to trade,
 * the VIP level, the week's race) and lights up with a red dot when something waits to be taken. A card
 * opens its activity in a sheet; so do the page's addresses for them (/#wheel, /#checkin, …).
 */

export const ACTIVITIES = [
  "wheel",
  "checkin",
  "missions",
  "shop",
  "vip",
  "referral",
  "tournament",
] as const;
export type ActivityId = (typeof ACTIVITIES)[number];
const isActivity = (v: string): v is ActivityId =>
  (ACTIVITIES as readonly string[]).includes(v);

/** Each activity's short name and icon, for the shortcut chips on the page and the tabs in the sheet. */
export const ACTIVITY_CHIPS: Record<
  ActivityId,
  { label: string; icon: GameIconName }
> = {
  wheel: { label: "กงล้อ", icon: "wheel" },
  checkin: { label: "เช็คอิน", icon: "calendar" },
  missions: { label: "ภารกิจ", icon: "fire" },
  shop: { label: "แลกแต้ม", icon: "gift" },
  vip: { label: "VIP", icon: "crown" },
  referral: { label: "ชวนเพื่อน", icon: "handshake" },
  tournament: { label: "ทัวร์นาเมนต์", icon: "sparkle" },
};

/** ready: something to take now; done: today's is taken; idle: where it stands; off: closed for now */
type Tone = "ready" | "done" | "idle" | "off";

export interface ActivityCard {
  id: ActivityId;
  title: string;
  art: ArtName;
  status: string;
  /** what the activity gives, in the back office's own figures (lit gold), under the title */
  sub?: ReactNode;
  tone: Tone;
  wide?: boolean;
}

/** Satang as whole baht: 300000 → "฿3,000" */
const baht = (satang: number) => `฿${formatMoney(Math.round(satang / 100), 0)}`;
const count = (n: number) => n.toLocaleString("en-US");
/** Basis points as members read a rate: 80 → "0.8%" */
const percent = (bp: number) => `${Math.round(bp) / 100}%`;
/** A figure to win or earn, gold like every prize figure on the site */
const gold = (figure: string) => (
  <span className="font-semibold text-gold-300 tabular-nums">{figure}</span>
);

/**
 * The cards of the activities running now, in the order members know them from the page, each with where
 * the member stands. Without the tournament's board there is no tournament card; `clock` false leaves out
 * the tournament's countdown (and the re-render every second it takes).
 */
export function useActivityCards(
  board: Board | null,
  clock = true,
): ActivityCard[] {
  const site = useSiteInfo();
  const { member } = useAppState();
  const tier = useTier(member);
  const { t, rich } = useI18n();
  const now = useClockSeconds(clock && !!board);
  const cards: ActivityCard[] = [];
  const off = t("ปิดชั่วคราว");

  const wheel = site?.wheel;
  if (wheel && wheel.prizes.length >= 2) {
    const top = Math.max(...wheel.prizes);
    const card = {
      id: "wheel",
      title: t("กงล้อนำโชค"),
      art: "wheel",
      // the wheel's top prize, while it turns
      sub:
        wheel.enabled && top > 0
          ? rich("รางวัลใหญ่ {amount}", { amount: gold(baht(top)) })
          : undefined,
    } as const;
    const spinsLeft =
      member && wheel.dailyLimit > 0
        ? Math.max(0, wheel.dailyLimit - member.wheel.spinsToday)
        : null;
    if (!wheel.enabled) cards.push({ ...card, status: off, tone: "off" });
    else if (!member)
      cards.push({ ...card, status: t("หมุนลุ้นเครดิตฟรี"), tone: "idle" });
    else if (spinsLeft === 0)
      cards.push({ ...card, status: t("วันนี้หมุนครบแล้ว"), tone: "done" });
    else if (member.points < wheel.cost)
      cards.push({
        ...card,
        status: t("ครั้งละ {n} แต้ม", { n: count(wheel.cost) }),
        tone: "idle",
      });
    else
      cards.push({
        ...card,
        status:
          spinsLeft !== null
            ? t("หมุนได้อีก {n} ครั้ง", { n: spinsLeft })
            : t("หมุนได้เลย"),
        tone: "ready",
      });
  }

  const checkin = site?.checkin ?? DEFAULT_ACTIVITIES.checkin;
  {
    const round = checkin.rewards.reduce((sum, n) => sum + n, 0);
    const card = {
      id: "checkin",
      title: t("เช็คอินรายวัน"),
      art: "calendar",
      // a whole round's points
      sub:
        checkin.enabled && round > 0
          ? rich("{days} วัน รวม {n} แต้ม", {
              days: count(checkin.rewards.length),
              n: gold(count(round)),
            })
          : undefined,
    } as const;
    const c = member?.checkin;
    if (!checkin.enabled) cards.push({ ...card, status: off, tone: "off" });
    else if (!c)
      cards.push({ ...card, status: t("รับแต้มฟรีทุกวัน"), tone: "idle" });
    else if (c.claimedToday)
      cards.push({ ...card, status: t("เช็คอินแล้ว"), tone: "done" });
    else if (c.missing > 0)
      cards.push({ ...card, status: t("ฝากเงินก่อนจึงรับได้"), tone: "idle" });
    else
      cards.push({
        ...card,
        status: t("วันที่ {day} รับ +{n} แต้ม", {
          day: c.day,
          n: count(checkin.rewards[c.day - 1] ?? 0),
        }),
        tone: "ready",
      });
  }

  const missions = site?.missions ?? [];
  if (missions.length > 0) {
    const points = missions.reduce((sum, m) => sum + m.points, 0);
    const card = {
      id: "missions",
      title: t("ภารกิจวันนี้"),
      art: "chest",
      // the day's missions, all done
      sub:
        points > 0
          ? rich("ทำครบ {count} ภารกิจ รับ {n} แต้ม", {
              count: count(missions.length),
              n: gold(count(points)),
            })
          : undefined,
    } as const;
    if (!member)
      cards.push({ ...card, status: t("ทำภารกิจ รับแต้มเพิ่ม"), tone: "idle" });
    else {
      const facts = {
        deposited: member.missions.deposited,
        bets: member.missions.bets,
        checkedIn: member.checkin.claimedToday,
        spins: member.wheel.spinsToday,
      };
      const claimed = new Set(member.missions.claimed);
      const ready = missions.filter(
        (m) => !claimed.has(m.id) && missionProgress(m, facts).done,
      ).length;
      const done = missions.filter((m) => claimed.has(m.id)).length;
      if (ready > 0)
        cards.push({
          ...card,
          status: t("รับแต้มได้ {n} ภารกิจ", { n: ready }),
          tone: "ready",
        });
      else if (done === missions.length)
        cards.push({ ...card, status: t("ครบทุกภารกิจแล้ว"), tone: "done" });
      else
        cards.push({
          ...card,
          status: t("สำเร็จ {done}/{total}", { done, total: missions.length }),
          tone: "idle",
        });
    }
  }

  const shop = site?.shop;
  if (shop?.enabled && shop.items.length > 0) {
    const first = shop.items.reduce((a, b) => (b.points < a.points ? b : a));
    const card = {
      id: "shop",
      title: t("แลกแต้มเป็นเครดิต"),
      art: "gifts",
      // the first trade within reach
      sub:
        first.credit > 0
          ? rich("{points} แต้ม แลกได้ {amount}", {
              points: gold(count(first.points)),
              amount: gold(baht(first.credit)),
            })
          : undefined,
    } as const;
    if (!member)
      cards.push({ ...card, status: t("สะสมแต้มแลกเครดิต"), tone: "idle" });
    else {
      const cheapest = first.points;
      const underLimit =
        shop.perMemberDaily <= 0 || member.shop.mineToday < shop.perMemberDaily;
      const deposited =
        !shop.requireDeposit || member.shop.deposited >= shop.minDeposit;
      const can = underLimit && deposited && member.points >= cheapest;
      cards.push({
        ...card,
        status: t("มี {n} แต้ม", { n: count(member.points) }),
        tone: can ? "ready" : "idle",
      });
    }
  }

  if (site?.levels) {
    const card = { id: "vip", title: t("ระดับ VIP"), art: "crown" } as const;
    const best = Math.max(...site.levels.tiers.map((x) => x.cashbackBp));
    if (!tier)
      cards.push({
        ...card,
        // the weekly cashback of the top level
        sub:
          best > 0
            ? rich("คืนยอดเสียสูงสุด {rate}", { rate: gold(percent(best)) })
            : undefined,
        status: t("เลื่อนระดับ รับโบนัส"),
        tone: "idle",
      });
    else
      cards.push({
        ...card,
        // the next level's bonus, else the cashback the member's level pays
        sub:
          tier.next && tier.next.bonus > 0
            ? rich("เลื่อนระดับ รับโบนัส {amount}", {
                amount: gold(baht(tier.next.bonus)),
              })
            : tier.tier.cashbackBp > 0
              ? rich("คืนยอดเสีย {rate}", {
                  rate: gold(percent(tier.tier.cashbackBp)),
                })
              : undefined,
        status: tier.next
          ? `${tier.tier.name} → ${tier.next.name}`
          : t("{tier} สูงสุดแล้ว", { tier: tier.tier.name }),
        tone: "idle",
      });
  }

  const rate = site?.rewards.aff1Bp ?? 0;
  if (rate > 0) {
    const second = site?.rewards.aff2Bp ?? 0;
    cards.push({
      id: "referral",
      title: t("ชวนเพื่อน รับค่าคอม"),
      art: "megaphone",
      // the second tier: friends of friends
      sub:
        second > 0
          ? rich("รับเพิ่ม {rate} จากเพื่อนของเพื่อน", {
              rate: gold(percent(second)),
            })
          : t("จ่ายค่าคอมเข้ากระเป๋าทุกวัน"),
      status:
        member && member.invited > 0
          ? t("ชวนแล้ว {n} คน", { n: count(member.invited) })
          : t("{rate}% ทุกยอดเล่น", { rate: Math.round(rate) / 100 }),
      tone: "idle",
    });
  }

  const race = site?.tournament;
  if (board && race) {
    const left =
      now === null
        ? null
        : Math.max(0, Math.floor(board.week.endsAt / 1000 - now));
    let ends: string | null = null;
    if (left !== null && left > 0) {
      const d = Math.floor(left / 86_400);
      const h = Math.floor((left % 86_400) / 3600);
      const m = Math.floor((left % 3600) / 60);
      ends = t("จบใน {time}", {
        time:
          d > 0
            ? t("{d} วัน {h} ชม.", { d, h })
            : h > 0
              ? t("{h} ชม. {m} นาที", { h, m })
              : t("{m} นาที", { m }),
      });
    }
    const mine = member
      ? board.places.find((p) => p.uid === member.id)
      : undefined;
    const leader = board.places[0];
    const pool = race.prizes.reduce((sum, p) => sum + p, 0);
    cards.push({
      id: "tournament",
      title: t("ทัวร์นาเมนต์ประจำสัปดาห์"),
      art: "trophy",
      wide: true,
      status: mine
        ? t("ตอนนี้อยู่อันดับ {n}", { n: mine.rank })
        : leader
          ? t("อันดับ 1 ยอดเล่น {amount}", { amount: baht(leader.bets) })
          : t("ยังไม่มีใครติดอันดับ"),
      sub: (
        <>
          {rich("รางวัลรวม {amount}", { amount: gold(baht(pool)) })}
          {ends ? ` · ${ends}` : null}
        </>
      ),
      tone: "idle",
    });
  }

  // Two to a row: one left over takes the whole row.
  const halves = cards.filter((c) => !c.wide);
  if (halves.length % 2 === 1) halves[halves.length - 1].wide = true;
  return cards;
}

/**
 * `tiles: false` leaves an activity's tile off the board while its sheet still opens from links (the home
 * page shows the tournament as its own podium, whose "see the table" opens #tournament here).
 */
export function ActivityHub({ board, tournamentTile = true }: { board: Board | null; tournamentTile?: boolean }) {
  const { t } = useI18n();
  const { member } = useAppState();
  const titleId = useId();
  const sheetTitleId = useId();
  const cards = useActivityCards(board);
  const [open, setOpen] = useState(false);
  // What the sheet shows; kept while it slides away so it does not go blank on the way out.
  const [shown, setShown] = useState<ActivityId | null>(null);
  const ids = cards.map((c) => c.id).join(" ");

  useEffect(() => {
    const here = (id: string): id is ActivityId =>
      isActivity(id) && ids.split(" ").includes(id);
    const show = (id: ActivityId) => {
      setShown(id);
      setOpen(true);
    };
    // The page's address for an activity (/#wheel, from another page or typed in) opens it.
    const fromAddress = () => {
      const id = window.location.hash.slice(1);
      if (here(id)) show(id);
    };
    // Links on the page to an activity (the shortcut chips, a banner, a mission's "go spin") open it in place,
    // Next's links too, which change the address without a hashchange. Links to another part of the page
    // (a mission's "go play") close the sheet so the member sees where they went.
    const onClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const link =
        event.target instanceof Element
          ? event.target.closest("a[href]")
          : null;
      if (
        !(link instanceof HTMLAnchorElement) ||
        (link.target && link.target !== "_self")
      )
        return;
      const url = new URL(link.href);
      if (
        url.origin !== window.location.origin ||
        url.pathname !== window.location.pathname ||
        !url.hash
      )
        return;
      const id = url.hash.slice(1);
      if (here(id)) {
        event.preventDefault();
        show(id);
      } else setOpen(false);
    };
    // After the first paint, so the sheet slides in on a page opened at /#wheel too.
    const frame = requestAnimationFrame(fromAddress);
    window.addEventListener("hashchange", fromAddress);
    document.addEventListener("click", onClick, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("hashchange", fromAddress);
      document.removeEventListener("click", onClick, true);
    };
  }, [ids]);

  if (cards.length === 0) return null;
  const current = cards.find((c) => c.id === shown);

  const close = () => {
    setOpen(false);
    // So the same address or chip opens it again.
    if (isActivity(window.location.hash.slice(1)))
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname + window.location.search,
      );
  };

  return (
    <section
      id="activities"
      aria-labelledby={titleId}
      className="scroll-mt-32 px-4 pt-10"
    >
      <SectionHeading
        id={titleId}
        art="coins"
        aside={
          member ? (
            <span className="inline-flex items-center gap-1 text-sm font-semibold text-gold-200 tabular-nums">
              <GameIcon name="coin" size={18} className="size-[18px]" />
              {t("มี {n} แต้ม", { n: count(member.points) })}
            </span>
          ) : (
            <span className="text-sm text-mist">
              {t("รางวัลฟรีทุกวัน แตะเพื่อเล่น")}
            </span>
          )
        }
      >
        {t("ศูนย์กิจกรรม")}
      </SectionHeading>

      <ul className="mt-4 grid grid-cols-2 gap-3">
        {cards.filter((c) => tournamentTile || c.id !== "tournament").map((c) => (
          <li key={c.id} className={c.wide ? "col-span-2" : undefined}>
            <Tile
              card={c}
              onOpen={() => {
                setShown(c.id);
                setOpen(true);
              }}
            />
          </li>
        ))}
      </ul>

      <Sheet
        open={open}
        onClose={close}
        full
        titleId={sheetTitleId}
        title={current?.title}
        bar={
          shown ? (
            <ActivityTabs cards={cards} current={shown} onPick={setShown} />
          ) : null
        }
      >
        <div className="activity-sheet">
          {shown ? <Activity id={shown} board={board} /> : null}
        </div>
      </Sheet>
    </section>
  );
}

const TONE: Record<Tone, string> = {
  ready: "bg-gold-400 text-gold-ink",
  done: "bg-velvet-950/90 text-jade",
  idle: "bg-velvet-950/85 text-gold-200",
  off: "bg-velvet-950/85 text-dust",
};

/** The red dot of a card (or shortcut chip) with something to take now. */
export function ReadyDot({ className }: { className?: string }) {
  const { t } = useI18n();
  return (
    <span className={cx("flex size-3", className)}>
      <span
        aria-hidden
        className="absolute inline-flex size-3 animate-ping rounded-full bg-alert opacity-60 motion-reduce:hidden"
      />
      <span
        aria-hidden
        className="relative inline-flex size-3 rounded-full bg-alert ring-2 ring-velvet-900"
      />
      <span className="sr-only">{t("มีรางวัลรอรับ")}</span>
    </span>
  );
}

/**
 * The other activities, one tap away inside the sheet (claim the check-in, then the missions it completed,
 * without closing): the one showing is lit, the ones with something to take carry the red dot.
 */
function ActivityTabs({
  cards,
  current,
  onPick,
}: {
  cards: ActivityCard[];
  current: ActivityId;
  onPick: (id: ActivityId) => void;
}) {
  const { t } = useI18n();
  const reduced = useReducedMotion();
  const listRef = useRef<HTMLUListElement>(null);

  // Keep the lit tab in view.
  useEffect(() => {
    const list = listRef.current;
    const lit = list?.querySelector<HTMLElement>(`[data-tab="${current}"]`);
    if (!list || !lit) return;
    list.scrollTo({
      left: lit.offsetLeft - (list.clientWidth - lit.offsetWidth) / 2,
      behavior: reduced ? "auto" : "smooth",
    });
  }, [current, reduced]);

  return (
    <ul
      ref={listRef}
      aria-label={t("ศูนย์กิจกรรม")}
      className="no-scrollbar -my-1 -ml-5 flex gap-1.5 overflow-x-auto py-1 pr-4 pl-5 [mask-image:linear-gradient(90deg,black_calc(100%_-_1rem),transparent)]"
    >
      {cards.map((c) => {
        const lit = c.id === current;
        return (
          <li key={c.id} className="shrink-0">
            <button
              type="button"
              data-tab={c.id}
              aria-current={lit ? "true" : undefined}
              onClick={(event) => {
                // The next activity starts at its top.
                event.currentTarget
                  .closest(".sheet-scroll")
                  ?.scrollTo({ top: 0 });
                onPick(c.id);
              }}
              className={cx(
                "relative flex min-h-11 items-center gap-1 rounded-md border py-1 pr-3 pl-1 text-[0.8125rem] font-semibold transition-colors",
                lit
                  ? "border-gold-600 bg-ruby-800 text-gold-300"
                  : "border-velvet-700 bg-velvet-950 text-mist hover:text-cream",
              )}
            >
              <GameIcon
                name={ACTIVITY_CHIPS[c.id].icon}
                size={28}
                className="size-7"
              />
              {t(ACTIVITY_CHIPS[c.id].label)}
              {c.tone === "ready" && !lit ? (
                <ReadyDot className="absolute -top-0.5 -right-0.5" />
              ) : null}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * One activity on the board, a navy card: its name and where the member stands at the top, then what it
 * gives beside its painted piece, which stands in the corner a little over the edge. The piece keeps its
 * own room: on a card too narrow for both, the words go above it (flex-wrap), never over it. A wide card
 * sets the piece beside all its words. One with something to take now is ringed twice in gold.
 */
function Tile({ card: c, onOpen }: { card: ActivityCard; onOpen: () => void }) {
  const ready = c.tone === "ready";
  const title = (
    <span
      className={cx(
        "font-display text-[1.0625rem] leading-tight text-balance text-cream",
        // clear of the red dot in the corner
        ready && "pr-3",
      )}
    >
      {c.title}
    </span>
  );
  const status = (
    <span
      className={cx(
        "inline-flex max-w-full items-center gap-1 rounded-sm px-2 py-1 text-xs leading-tight font-semibold tabular-nums",
        c.wide ? "mt-3" : "mt-1.5",
        TONE[c.tone],
      )}
    >
      {c.tone === "done" ? (
        <Check className="size-3.5 shrink-0" aria-hidden />
      ) : null}
      {c.status}
    </span>
  );
  // Balanced, so a narrow line breaks "ครบ 7 วัน / รับรวม 10 แต้ม" rather than leaving "แต้ม" alone.
  const sub = (place: string) =>
    c.sub ? (
      <span
        className={cx(
          "text-[0.8125rem] leading-snug text-balance text-mist",
          place,
        )}
      >
        {c.sub}
      </span>
    ) : null;
  const art = (place: string) => (
    <ArtImage
      name={c.art}
      sizes={c.wide ? "6rem" : "4.5rem"}
      className={cx(
        "pointer-events-none h-auto shrink-0 drop-shadow-[0_0.5rem_0.625rem_oklch(0.06_0.02_18/0.65)] transition-transform duration-300 ease-out group-hover:-translate-y-1 group-hover:-rotate-3 motion-reduce:transition-none",
        place,
      )}
    />
  );
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-haspopup="dialog"
      className={cx(
        "group relative isolate flex h-full w-full overflow-hidden rounded-xl border p-3.5 text-left",
        "bg-[linear-gradient(150deg,var(--color-velvet-800),var(--color-velvet-900)_55%,var(--color-velvet-950))]",
        "transition-[transform,border-color] duration-200 ease-out hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.985] motion-reduce:transition-none motion-reduce:hover:translate-y-0",
        ready
          ? "border-gold-500 shadow-[0_0_0_3px_var(--color-velvet-950),0_0_0_4px_var(--color-gold-700)]"
          : "border-velvet-700 hover:border-gold-700",
        c.wide ? "min-h-28 items-end gap-3" : "min-h-36 flex-col items-start",
      )}
    >
      {c.wide ? (
        <>
          <span className="flex min-w-0 flex-1 flex-col items-start self-start">
            {title}
            {sub("mt-1")}
            {status}
          </span>
          {art("-mb-2 mr-0.5 w-24 self-end")}
        </>
      ) : (
        <>
          {title}
          {status}
          {/* What it gives, beside the piece standing at the foot (past the padding, a little over the
              edge); a line too narrow for the words (under 6rem) puts them above it. The row fills the card,
              so the words stay under the status and the piece at the foot. */}
          <span className="flex w-full grow flex-wrap items-start gap-x-1.5 gap-y-1 pt-2">
            {sub("min-w-24 flex-1 basis-0")}
            {art("-mr-5 -mb-5 ml-auto w-[4.5rem] self-end")}
          </span>
        </>
      )}
      {ready ? <ReadyDot className="absolute top-3 right-3" /> : null}
    </button>
  );
}

/** The activity itself, as the page used to show it, in the sheet. */
function Activity({ id, board }: { id: ActivityId; board: Board | null }) {
  if (id === "wheel") return <LuckyWheel />;
  if (id === "checkin") return <DailyCheckin />;
  if (id === "missions") return <DailyMissions />;
  if (id === "shop") return <PointShop />;
  if (id === "vip") return <VipLadder />;
  if (id === "referral") return <ReferralCard />;
  return <TournamentBoard board={board} />;
}
