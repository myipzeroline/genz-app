"use client";

import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import objChest from "@/assets/art/obj-chest.webp";
import objEnvelope from "@/assets/art/obj-envelope.webp";
import objGifts from "@/assets/art/obj-gifts.webp";
import objHandshake from "@/assets/art/obj-handshake.webp";
import objTrophy from "@/assets/art/obj-trophy.webp";
import objWallet from "@/assets/art/obj-wallet.webp";
import objWelcome from "@/assets/art/obj-welcome.webp";
import { useI18n } from "@/i18n/client";
import { cx } from "@/lib/format";
import { useReducedMotion } from "@/lib/motion";
import type { Banner } from "@/server/public";
import { useAppState } from "@/lib/store";
import { useUI } from "@/lib/ui";
import { imageSrc } from "@/lib/media-ref";

/** A banner from the back office as a slide: its tone and illustration in this site's palette and art set. */
type PromoSlide = {
  id: string;
  tag: string;
  title: string;
  /** The title as staff wrote it: a [bracketed] phrase stays on one line when it fits. */
  heading: string;
  body: string;
  cta: string;
  action: { kind: "register" } | { kind: "link"; href: string; external: boolean };
  tone: "ruby" | "wine" | "gold" | "plum";
  art: StaticImageData;
  image: string | null;
  showText: boolean;
};

const TONES: Record<Banner["tone"], PromoSlide["tone"]> = { violet: "plum", gold: "gold", red: "ruby", night: "wine" };
/** The back office's art choices, drawn from the painted set. */
const ART: Record<string, StaticImageData> = {
  gift: objGifts,
  envelope: objEnvelope,
  "phone-check": objWallet,
  "phone-share": objHandshake,
  trophy: objTrophy,
  coins: objChest,
};
/** Addresses of the old member site, as banners may still carry them, and where they live now. */
const MOVED: Record<string, string> = {
  "/cashback": "/wallet#rewards",
  "/affiliate": "/#referral",
  "/wallet/deposit": "/wallet#deposit",
  "/wallet/withdraw": "/wallet#withdraw",
  "/activities": "/#wheel",
  "/vouchers": "/wallet#rewards",
};

function toSlide(b: Banner): PromoSlide {
  const plain = (s: string) => s.replace(/[[\]]/g, "");
  const external = /^https?:\/\//.test(b.href);
  const register = b.href === "/register";
  return {
    id: `b${b.id}`,
    tag: b.tag,
    title: plain(b.title),
    heading: b.title,
    body: b.subtitle,
    cta: b.cta || "ดูรายละเอียด",
    action: register ? { kind: "register" } : { kind: "link", href: external ? b.href : (MOVED[b.href] ?? b.href), external },
    tone: TONES[b.tone] ?? "ruby",
    // A sign-up banner is the host's welcome, whatever art it was given.
    art: register ? objWelcome : (ART[b.art] ?? ART.gift),
    image: b.image,
    showText: b.showText,
  };
}

export function PromoCarousel({ banners }: { banners: Banner[] }) {
  const slides = banners.map(toSlide);
  const reduced = useReducedMotion();
  const { member } = useAppState();
  const { openAuth } = useUI();
  const { t, href } = useI18n();
  const viewportRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [userPaused, setUserPaused] = useState(false);
  const [interacting, setInteracting] = useState(false);

  const autoplay = !reduced && !userPaused;
  const paused = !autoplay || interacting;

  function goTo(next: number) {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const target = (next + slides.length) % slides.length;
    viewport.scrollTo({ left: target * viewport.clientWidth, behavior: reduced ? "auto" : "smooth" });
    setIndex(target);
  }

  // Follow manual swipes once scrolling settles.
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onScroll = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const i = Math.round(viewport.scrollLeft / viewport.clientWidth);
        setIndex(Math.min(slides.length - 1, Math.max(0, i)));
      }, 90);
    };
    viewport.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      clearTimeout(timer);
      viewport.removeEventListener("scroll", onScroll);
    };
  }, [slides.length]);

  if (slides.length === 0) return null;

  return (
    <section
      aria-roledescription="carousel"
      aria-label={t("โปรโมชั่นเด่น")}
      data-paused={paused}
      className="carousel px-4 pt-3"
      onPointerEnter={(e) => e.pointerType === "mouse" && setInteracting(true)}
      onPointerLeave={(e) => e.pointerType === "mouse" && setInteracting(false)}
      onTouchStart={() => setInteracting(true)}
      onTouchEnd={() => setInteracting(false)}
      onFocus={() => setInteracting(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setInteracting(false);
      }}
    >
      <div className="relative">
        <div
          ref={viewportRef}
          className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain rounded-md shadow-[0_1rem_2rem_oklch(0.05_0.03_var(--velvet-h)/0.5)]"
        >
          {slides.map((slide, i) => (
            <Slide key={slide.id} slide={slide} position={i} total={slides.length}>
              {slide.action.kind === "register" && !member ? (
                <button type="button" onClick={() => openAuth("register")} className="absolute inset-0 z-[1]">
                  <span className="sr-only">
                    {t(slide.cta)}: {t(slide.title)}. {t(slide.body)}
                  </span>
                </button>
              ) : slide.action.kind === "link" && slide.action.external ? (
                <a href={slide.action.href} target="_blank" rel="noopener noreferrer" className="absolute inset-0 z-[1]">
                  <span className="sr-only">
                    {t(slide.cta)}: {t(slide.title)}. {t(slide.body)}
                  </span>
                </a>
              ) : (
                <Link
                  href={slide.action.kind === "link" ? href(slide.action.href) : href("/promotions")}
                  className="absolute inset-0 z-[1]"
                >
                  <span className="sr-only">
                    {t(slide.cta)}: {t(slide.title)}. {t(slide.body)}
                  </span>
                </Link>
              )}
            </Slide>
          ))}
        </div>
      </div>

      {/* On a phone narrower than 400px the slide keeps to its title and button (2:1); the offer's terms show
          here in full, under it. Every caption sits in one cell and only the current one is visible, so the
          height is the tallest one's and nothing jumps as the slides turn. */}
      <div className="mt-2.5 grid min-[400px]:hidden" aria-hidden>
        {slides.map((slide, i) =>
          slide.image && !slide.showText ? null : (
            <p
              key={slide.id}
              className={cx("col-start-1 row-start-1 text-sm leading-snug text-pretty text-mist transition-opacity duration-300 [&:lang(km)]:leading-[1.6] [&:lang(lo)]:leading-[1.6]", i === index ? "opacity-100" : "invisible opacity-0")}
            >
              {t(slide.body)}
            </p>
          ),
        )}
      </div>

      <div className="mt-1 flex items-center gap-1">
        <div className="flex flex-1 gap-1.5">
          {slides.map((slide, i) => (
            <button
              key={slide.id}
              type="button"
              onClick={() => goTo(i)}
              aria-label={t("ไปที่โปร {n}: {title}", { n: i + 1, title: t(slide.title) })}
              aria-current={i === index ? "true" : undefined}
              className="flex min-h-11 flex-1 items-center"
            >
              <span className="seg" data-state={i < index ? "done" : i === index ? "active" : "idle"}>
                <span
                  className="seg-fill"
                  onAnimationEnd={i === index && autoplay ? () => goTo(index + 1) : undefined}
                />
              </span>
            </button>
          ))}
        </div>
        {/* Swipe covers touch screens; mouse users get explicit arrows. */}
        <button
          type="button"
          onClick={() => goTo(index - 1)}
          className="ml-1 hidden size-11 shrink-0 place-items-center rounded-full text-mist transition-colors hover:bg-velvet-850 hover:text-cream pointer-fine:grid"
          aria-label={t("โปรก่อนหน้า")}
        >
          <ChevronLeft className="size-5" aria-hidden />
        </button>
        <button
          type="button"
          onClick={() => goTo(index + 1)}
          className="hidden size-11 shrink-0 place-items-center rounded-full text-mist transition-colors hover:bg-velvet-850 hover:text-cream pointer-fine:grid"
          aria-label={t("โปรถัดไป")}
        >
          <ChevronRight className="size-5" aria-hidden />
        </button>
        <button
          type="button"
          onClick={() => setUserPaused((p) => !p)}
          aria-pressed={userPaused || reduced}
          aria-label={t("หยุดเลื่อนโปรอัตโนมัติ")}
          disabled={reduced}
          className="grid size-11 shrink-0 place-items-center rounded-full text-mist transition-colors hover:text-cream disabled:opacity-40"
        >
          {userPaused || reduced ? <Play className="size-4" aria-hidden /> : <Pause className="size-4" aria-hidden />}
        </button>
      </div>
    </section>
  );
}

function Slide({
  slide,
  position,
  total,
  children,
}: {
  slide: PromoSlide;
  position: number;
  total: number;
  children: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <div
      role="group"
      aria-roledescription={t("สไลด์")}
      aria-label={t("{n} จาก {total}", { n: position + 1, total })}
      data-tone={slide.tone}
      // 2:1, or taller when the words need it (a narrow phone): clip rather than hidden, so the box can grow
      // to its content, and the rest of the row stretches to match
      className="promo relative aspect-[2/1] w-full shrink-0 snap-center snap-always overflow-clip"
    >
      {slide.image ? (
        // Uploaded in the back office; served by /media from the shared database.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageSrc(slide.image, 1200) ?? ""} alt="" className="pointer-events-none absolute inset-0 size-full object-cover" loading={position === 0 ? "eager" : "lazy"} />
      ) : null}
      {slide.image && !slide.showText ? null : (
      <>
      {/* Staff's tag rides on the art half like a sticker, never as a label above the title */}
      {slide.tag ? (
        <span className="pointer-events-none absolute top-3 right-3 z-[1] rounded-full bg-gold-400 px-2.5 py-0.5 text-xs font-semibold text-gold-ink shadow-[0_0.25rem_0.5rem_oklch(0.05_0.03_var(--velvet-h)/0.5)]" aria-hidden>
          {t(slide.tag)}
        </span>
      ) : null}
      <div className="pointer-events-none absolute inset-y-0 right-0 w-[44%]" aria-hidden>
        <Image
          src={slide.art}
          alt=""
          sizes="10rem"
          preload={position === 0}
          draggable={false}
          className="absolute top-1/2 left-1/2 h-auto w-[min(10rem,92%)] -translate-x-1/2 -translate-y-1/2 drop-shadow-[0_0.75rem_1rem_oklch(0.05_0.02_18/0.6)]"
        />
      </div>

      <div className="relative flex min-h-full max-w-[60%] flex-col justify-center gap-1.5 py-4 pr-2 pl-5" aria-hidden>
        <p className="gold-type line-clamp-2 font-display text-[1.375rem] leading-[1.2] font-bold">
          {/* Thai breaks between words, so "ครบทุกสนาม [จบในเว็บเดียว]" could leave "จบใน" behind on the first line */}
          {slide.heading.split(/(\[[^\]]*\])/).map((part, i) =>
            part.startsWith("[") && part.endsWith("]") ? (
              <span key={i} className="inline-block">
                {part.slice(1, -1)}
              </span>
            ) : (
              part
            ),
          )}
        </p>
        {/* On a narrow phone the body shows as a caption under the slide (above), so the slide stays 2:1 */}
        <p className="hidden text-sm leading-snug text-cream min-[400px]:block">{t(slide.body)}</p>
        <span className="mt-1 inline-flex w-fit items-center gap-1 rounded-md bg-cream px-3 py-1 text-[0.8125rem] font-semibold text-ink">
          {t(slide.cta)}
          <ChevronRight className="size-3.5" aria-hidden />
        </span>
      </div>
      </>
      )}

      {children}
    </div>
  );
}
