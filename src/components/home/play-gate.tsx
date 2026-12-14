"use client";

import { Download, Play } from "lucide-react";
import { useEffect, useId, useRef, useSyncExternalStore, type CSSProperties } from "react";
import objPalace from "@/assets/art/obj-palace.webp";
import { useI18n } from "@/i18n/client";
import type { Game } from "@/lib/data";
import { useReducedMotion } from "@/lib/motion";
import { useSiteInfo } from "@/lib/site-info";
import { useAppState } from "@/lib/store";
import { GameAccountCard } from "../game-account";
import { Picture } from "../picture";
import { SectionHeading } from "../section-heading";

/**
 * The way into the games. pussy888 games run in pussy888's own app (Android) or its web version
 * (iPhone), signed in with the member's game account, so this section hands members that sign-in
 * and the way in for their phone, and shows guests what they get by signing up. The games staff list
 * in the back office (/lobby) are dealt out above it as a hand of cards.
 */

type Platform = "ios" | "android" | null;

const subscribeNothing = () => () => {};
function platformOf(): Platform {
  const ua = navigator.userAgent;
  // iPadOS asks for desktop pages, so it reads as a Mac with a touch screen.
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  if (/Android/i.test(ua)) return "android";
  return null;
}
/** The visitor's phone; null on the server and on computers, where both ways in sit side by side. */
const usePlatform = () => useSyncExternalStore(subscribeNothing, platformOf, () => null);

const GUEST_STEPS = ["สมัครด้วยเบอร์มือถือ", "รับยูส pussy888 ทันที", "เล่นบน Android หรือ iPhone"];

/** Card slots from left to right: offset (cqw), tilt (deg), size, stacking, and the order they are dealt in. */
const SLOTS = [
  { x: -27, r: -15, s: 0.84, z: 1, d: 3 },
  { x: -14, r: -7.5, s: 0.92, z: 2, d: 1 },
  { x: 0, r: 0, s: 1, z: 3, d: 0 },
  { x: 14, r: 7.5, s: 0.92, z: 2, d: 2 },
  { x: 27, r: 15, s: 0.84, z: 1, d: 4 },
];

/** Popular games first: the top one in the middle, the next two beside it, then the outside pair. */
function dealHand(games: Game[]) {
  const picks = [...games.filter((g) => g.tags.includes("hot")), ...games.filter((g) => !g.tags.includes("hot"))];
  if (picks.length >= 5) return [picks[3], picks[1], picks[0], picks[2], picks[4]].map((game, i) => ({ game, slot: SLOTS[i] }));
  if (picks.length >= 3) return [picks[1], picks[0], picks[2]].map((game, i) => ({ game, slot: SLOTS[i + 1] }));
  return [];
}

export function PlayGate({ games }: { games: Game[] }) {
  const titleId = useId();
  const { member } = useAppState();
  const site = useSiteInfo();
  const { t } = useI18n();
  const platform = usePlatform();
  const reduced = useReducedMotion();
  const fanRef = useRef<HTMLDivElement>(null);
  const hand = dealHand(games);

  // Deal the hand once as it scrolls into view. A hand already on screen, or with motion turned
  // down, simply stays fanned out (that is also how the page is first drawn).
  useEffect(() => {
    const fan = fanRef.current;
    if (!fan || reduced || typeof IntersectionObserver === "undefined") return;
    if (fan.getBoundingClientRect().top < window.innerHeight) return;
    fan.dataset.deal = "stacked";
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        fan.dataset.deal = "dealt";
        observer.disconnect();
      },
      { threshold: 0.4 },
    );
    observer.observe(fan);
    return () => {
      observer.disconnect();
      delete fan.dataset.deal;
    };
  }, [reduced]);

  return (
    <section id="games" aria-labelledby={titleId} className="scroll-mt-32 px-4 pt-7">
      <SectionHeading
        id={titleId}
        emoji="slot-machine"
        art={objPalace}
        aside={games.length > 0 ? <span className="text-sm text-mist">{t("{count} เกม", { count: games.length })}</span> : undefined}
      >
        {t("เข้าเล่น pussy888")}
      </SectionHeading>

      <div className="mt-5">
        {hand.length > 0 ? (
          <>
            <p className="sr-only">{t("เกมยอดนิยมในแอป: {list}", { list: hand.map(({ game }) => game.name).join(", ") })}</p>
            <div ref={fanRef} className="deal relative z-10 mx-auto w-full max-w-[24rem]" aria-hidden>
              {hand.map(({ game, slot }) => (
                <div
                  key={game.id}
                  className="deal-card"
                  style={{ "--x": `${slot.x}cqw`, "--r": `${slot.r}deg`, "--s": slot.s, "--d": slot.d, zIndex: slot.z } as CSSProperties}
                >
                  <div className="game-art size-full" style={{ "--h": game.hue } as CSSProperties}>
                    <Picture src={game.image} cdnWidth={300} alt="" fill sizes="7rem" draggable={false} className="object-cover" />
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : null}

        {/* The table the hand is dealt onto: the cards rest on its top edge */}
        <div
          className={
            "rounded-3xl border border-velvet-700 bg-[radial-gradient(90%_55%_at_50%_0%,oklch(0.34_calc(0.12*var(--accent-c))_var(--accent-h)/0.75),transparent_70%),var(--color-velvet-900)] px-4 pb-5 " +
            (hand.length > 0 ? "-mt-12 pt-16" : "pt-5")
          }
        >
          {member ? (
            <>
              <div className="text-center">
                <p className="gold-type font-display text-[1.5rem] leading-tight font-bold text-balance">{t("พร้อมเล่นแล้ว")}</p>
                <p className="mt-1.5 leading-relaxed text-pretty text-mist">{t("คัดลอกยูสและรหัส แล้วกดเปิดเกมด้านล่าง")}</p>
              </div>
              <GameAccountCard compact className="mt-4" />
              <WaysIn platform={platform} android={site?.androidUrl || null} ios={site?.iosUrl || null} />
            </>
          ) : (
            <>
              {/* How it works, not another sign-up button: the hero above and the header carry those */}
              <p className="gold-type text-center font-display text-[1.5rem] leading-tight font-bold text-balance">{t("สมัครฟรี รับยูสเข้าเล่นทันที")}</p>
              <ol className="mt-5 grid grid-cols-3 gap-2 text-center text-[0.8125rem] leading-snug text-mist">
                {GUEST_STEPS.map((step, i) => (
                  <li key={step} className="flex flex-col items-center gap-1.5 text-balance">
                    <span className="grid size-8 place-items-center rounded-full border border-gold-600 font-semibold text-gold-300" aria-hidden>
                      {i + 1}
                    </span>
                    {t(step)}
                  </li>
                ))}
              </ol>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

/**
 * The way in for the member's phone: iPhone plays pussy888's web version, Android installs the app.
 * The phone's own way leads; the other stays one tap away. Computers get both side by side.
 */
function WaysIn({ platform, android, ios }: { platform: Platform; android: string | null; ios: string | null }) {
  const { t } = useI18n();
  if (!android && !ios) return null;
  const link = "inline-flex min-h-11 w-full items-center justify-center gap-1.5 text-sm text-mist underline-offset-4 hover:text-cream hover:underline";

  if (platform === "ios" && ios) {
    return (
      <div className="mt-4">
        <a href={ios} target="_blank" rel="noopener noreferrer" className="btn btn-lg btn-gold gloss w-full">
          <Play className="size-5" aria-hidden />
          {t("เล่นเลยบน iPhone")}
        </a>
        {android ? (
          <a href={android} target="_blank" rel="noopener noreferrer" className={`${link} mt-1`}>
            <Download className="size-4" aria-hidden />
            {t("ใช้ Android? ดาวน์โหลดแอป")}
          </a>
        ) : null}
      </div>
    );
  }

  if (platform === "android" && android) {
    return (
      <div className="mt-4">
        <a href={android} target="_blank" rel="noopener noreferrer" className="btn btn-lg btn-gold gloss w-full">
          <Download className="size-5" aria-hidden />
          {t("ดาวน์โหลดแอป Android")}
        </a>
        <p className="mt-2 text-center text-sm text-pretty text-dust">{t("ติดตั้งแล้ว เปิดแอปแล้วใส่ยูสและรหัสด้านบน")}</p>
        {ios ? (
          <a href={ios} target="_blank" rel="noopener noreferrer" className={`${link} mt-1`}>
            <Play className="size-4" aria-hidden />
            {t("ใช้ iPhone? เล่นบนเว็บ")}
          </a>
        ) : null}
      </div>
    );
  }

  return (
    <div className="mt-4 grid grid-cols-2 gap-2">
      {android ? (
        <a href={android} target="_blank" rel="noopener noreferrer" className="btn btn-outline min-h-14 flex-col gap-0 py-2">
          <span className="flex items-center gap-1.5">
            <Download className="size-4" aria-hidden />
            Android
          </span>
          <span className="text-xs font-normal text-mist">{t("ดาวน์โหลดแอป")}</span>
        </a>
      ) : null}
      {ios ? (
        <a href={ios} target="_blank" rel="noopener noreferrer" className="btn btn-outline min-h-14 flex-col gap-0 py-2">
          <span className="flex items-center gap-1.5">
            <Play className="size-4" aria-hidden />
            iPhone
          </span>
          <span className="text-xs font-normal text-mist">{t("เล่นบนเว็บ")}</span>
        </a>
      ) : null}
    </div>
  );
}
