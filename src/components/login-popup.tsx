"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import objMegaphone from "@/assets/art/obj-megaphone.webp";
import { useI18n } from "@/i18n/client";
import { imageSrc } from "@/lib/media-ref";
import { useReducedMotion } from "@/lib/motion";
import { usePopupQueue } from "@/lib/popup";
import { useSiteInfo } from "@/lib/site-info";
import { useAppState } from "@/lib/store";
import type { LoginPopupInfo } from "@/server/public";

/*
 * The popup staff put up for signed-in members (back office: popup page): it shows after signing in,
 * and once each time the site is opened signed in. One announcement or a few to swipe through, each a
 * picture, words or both, with a button. "Not again today" holds until tomorrow, unless staff change it.
 */

/** This tab's visit: which member saw which popup already. Kept in memory too, for browsers without storage. */
const SEEN = "pm-login-popup";
/** Per member: the day and popup they asked not to see again. */
const HIDE = "pm-login-popup-hide";
let seenThisVisit: string | null = null;

const today = () => new Date().toDateString();

function wasSeen(key: string) {
  if (seenThisVisit === key) return true;
  try {
    return sessionStorage.getItem(SEEN) === key;
  } catch {
    return false;
  }
}

function markSeen(key: string) {
  seenThisVisit = key;
  try {
    sessionStorage.setItem(SEEN, key);
  } catch {
    // Remembered in memory for this page.
  }
}

function forgetSeen() {
  seenThisVisit = null;
  try {
    sessionStorage.removeItem(SEEN);
  } catch {
    // Nothing kept.
  }
}

function hiddenToday(memberId: number, stamp: string) {
  try {
    return localStorage.getItem(`${HIDE}:${memberId}`) === `${today()}|${stamp}`;
  } catch {
    return false;
  }
}

function hideToday(memberId: number, stamp: string) {
  try {
    localStorage.setItem(`${HIDE}:${memberId}`, `${today()}|${stamp}`);
  } catch {
    // Private browsing without storage: it shows again next visit.
  }
}

/** Whether a sheet is open (components/sheet marks the page): the popup waits for the member to finish with it. */
function subscribeSheets(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-sheet"] });
  return () => observer.disconnect();
}
const sheetOpen = () => Boolean(document.documentElement.dataset.sheet);
const serverFalse = () => false;

type Shown = { key: string; memberId: number; popup: LoginPopupInfo };

/** The tallest a picture may stand (.notice-image in globals.css says the same). */
const NOTICE_IMAGE_MAX_HEIGHT = "min(60dvh, 34rem)";

export function LoginPopup() {
  const popup = useSiteInfo()?.loginPopup ?? null;
  const { member, loaded } = useAppState();
  const memberId = member?.id ?? null;
  const gamePopups = usePopupQueue().length;
  const sheet = useSyncExternalStore(subscribeSheets, sheetOpen, serverFalse);
  const [shown, setShown] = useState<Shown | null>(null);
  const [notToday, setNotToday] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  const labelId = useId();

  // Signing out ends the visit's "already seen": the next sign-in shows the popup again.
  const lastMember = useRef<number | null>(null);
  useEffect(() => {
    if (!loaded) return;
    if (lastMember.current !== null && memberId === null) forgetSeen();
    lastMember.current = memberId;
  }, [loaded, memberId]);

  const key = popup && memberId !== null ? `${memberId}|${popup.stamp}` : null;
  const showing = shown !== null && shown.memberId === memberId;
  // News a member must not miss (signed in, money in) and a sheet they opened go first.
  const clear = gamePopups === 0 && !sheet;

  useEffect(() => {
    if (!key || !popup || memberId === null || !clear || shown) return;
    if (wasSeen(key) || hiddenToday(memberId, popup.stamp)) return;
    const timer = window.setTimeout(() => {
      markSeen(key);
      setNotToday(false);
      setShown({ key, memberId, popup });
    }, 700);
    return () => window.clearTimeout(timer);
  }, [key, popup, memberId, clear, shown]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (showing && !dialog.open) {
      dialog.showModal();
      // The close button, not the picture's link that comes first.
      dialog.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    }
    if (!showing && dialog.open) dialog.close();
  }, [showing]);

  // While it is up, the page stays still and other surprises (the welcome-back offer) wait.
  useEffect(() => {
    if (!showing) return;
    const root = document.documentElement;
    root.dataset.popup = "open";
    return () => {
      delete root.dataset.popup;
    };
  }, [showing]);

  /** The dialog closed (the button, Escape, the backdrop, a link, or signing out): remember "not again today" if ticked. */
  const finished = () => {
    if (shown && notToday && shown.memberId === memberId) hideToday(shown.memberId, shown.popup.stamp);
    setShown(null);
  };
  const close = () => ref.current?.close();

  return (
    <dialog
      ref={ref}
      className="notice-popup"
      aria-labelledby={labelId}
      onClose={finished}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      {shown ? <NoticeCard key={shown.key} popup={shown.popup} labelId={labelId} notToday={notToday} onNotToday={setNotToday} onClose={close} /> : null}
    </dialog>
  );
}

function NoticeCard({
  popup,
  labelId,
  notToday,
  onNotToday,
  onClose,
}: {
  popup: LoginPopupInfo;
  labelId: string;
  notToday: boolean;
  onNotToday: (v: boolean) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const reduced = useReducedMotion();
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const checkId = useId();
  const slides = popup.slides;
  const many = slides.length > 1;

  // Follow swipes once the scrolling settles.
  useEffect(() => {
    const el = track.current;
    if (!el || !many) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onScroll = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setIndex(Math.min(slides.length - 1, Math.max(0, Math.round(el.scrollLeft / el.clientWidth)))), 90);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      clearTimeout(timer);
      el.removeEventListener("scroll", onScroll);
    };
  }, [many, slides.length]);

  const goTo = (i: number) => {
    const el = track.current;
    if (!el) return;
    el.scrollTo({ left: i * el.clientWidth, behavior: reduced ? "auto" : "smooth" });
    setIndex(i);
  };

  return (
    <div className="notice-card">
      <h2 id={labelId} className="sr-only">
        {t("ประกาศ")}
      </h2>
      <div ref={track} className={many ? "no-scrollbar flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain" : "flex"}>
        {slides.map((slide, i) => (
          <section
            key={slide.id}
            role={many ? "group" : undefined}
            aria-roledescription={many ? t("สไลด์") : undefined}
            aria-label={many ? t("{n} จาก {total}", { n: i + 1, total: slides.length }) : undefined}
            inert={many && i !== index ? true : undefined}
            className="flex w-full shrink-0 snap-center snap-always flex-col justify-center"
          >
            <Slide slide={slide} first={i === 0} onLeave={onClose} />
          </section>
        ))}
      </div>

      {many ? (
        <div className="mt-3.5 flex justify-center gap-1.5">
          {slides.map((slide, i) => (
            <button
              key={slide.id}
              type="button"
              onClick={() => goTo(i)}
              aria-label={t("ประกาศ {n} จาก {total}", { n: i + 1, total: slides.length })}
              aria-current={i === index ? "true" : undefined}
              className="grid h-6 min-w-6 place-items-center"
            >
              <span className={i === index ? "h-2 w-6 rounded-full bg-gold-400 transition-[width]" : "h-2 w-2 rounded-full bg-velvet-600 transition-[width]"} />
            </button>
          ))}
        </div>
      ) : null}

      <div className="mt-3.5 flex flex-col items-center gap-2.5">
        <button type="button" data-autofocus onClick={onClose} className="btn btn-lg btn-gold w-full">
          {t("ปิด")}
        </button>
        <label htmlFor={checkId} className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 px-2 text-sm text-mist">
          <input id={checkId} type="checkbox" checked={notToday} onChange={(e) => onNotToday(e.target.checked)} className="size-5 accent-[var(--color-gold-400)]" />
          {t("วันนี้ไม่ต้องแสดงอีก")}
        </label>
      </div>
    </div>
  );
}

/** One announcement: the picture whole (a tap follows the link), the words, and the button. */
function Slide({ slide, first, onLeave }: { slide: LoginPopupInfo["slides"][number]; first: boolean; onLeave: () => void }) {
  const { t } = useI18n();
  const picture = slide.image ? (
    // Uploaded in the back office: served by /media from the shared database, or by the image CDN.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={imageSrc(slide.image, 1080) ?? ""}
      width={slide.width || undefined}
      height={slide.height || undefined}
      alt={slide.title || t("ประกาศ")}
      loading={first ? "eager" : "lazy"}
      decoding="async"
      draggable={false}
      className="notice-image"
      // A tall poster narrows to its own shape at the height limit instead of sitting between dark bars.
      style={slide.width && slide.height ? { maxWidth: `calc(${NOTICE_IMAGE_MAX_HEIGHT} * ${(slide.width / slide.height).toFixed(4)})` } : undefined}
    />
  ) : null;

  return (
    <>
      {picture ? (
        slide.href ? (
          // The button below says where it goes; the picture is a larger target for the same place.
          <Go href={slide.href} onLeave={onLeave} tabIndex={-1} className="block rounded-[1.125rem]">
            {picture}
          </Go>
        ) : (
          picture
        )
      ) : (
        <Image src={objMegaphone} alt="" sizes="6rem" className="mx-auto mt-1 h-24 w-auto drop-shadow-[0_0.5rem_0.75rem_oklch(0.05_0.02_18/0.6)]" />
      )}
      {slide.title ? <p className="mt-3 px-1 font-display text-[1.375rem] leading-tight text-balance text-cream">{slide.title}</p> : null}
      {slide.body ? <p className="mt-1.5 px-1 text-[0.9375rem] leading-relaxed text-pretty whitespace-pre-line text-mist">{slide.body}</p> : null}
      {slide.href ? (
        <Go href={slide.href} onLeave={onLeave} className="btn btn-lg btn-ruby gloss mt-3.5 w-full">
          {slide.cta || t("ดูรายละเอียด")}
        </Go>
      ) : null}
    </>
  );
}

/** A site path opens in the app (the popup closes); an https address opens in a new tab. */
function Go({ href, onLeave, className, tabIndex, children }: { href: string; onLeave: () => void; className: string; tabIndex?: number; children: ReactNode }) {
  const { href: local } = useI18n();
  if (href.startsWith("https://")) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" onClick={onLeave} tabIndex={tabIndex} className={className}>
        {children}
      </a>
    );
  }
  return (
    <Link href={local(href)} onClick={onLeave} tabIndex={tabIndex} className={className}>
      {children}
    </Link>
  );
}
