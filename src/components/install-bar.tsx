"use client";

import { Ellipsis, EllipsisVertical, ExternalLink, Share, SquarePlus, X } from "lucide-react";
import Image from "next/image";
import { useId, useState, type ReactNode } from "react";
import { useI18n } from "@/i18n/client";
import { INSTALL_DISMISS_MS, INSTALL_DONE_MS, INSTALL_HIDE_KEY } from "@/lib/install-script";
import { Sheet } from "./sheet";

/**
 * "Add a shortcut" bar above the header, so players can keep the site on their phone's home screen
 * like an app. Whether it shows is decided before paint (lib/install-script.ts). The button uses
 * Chrome's own install prompt when the browser offers one; Safari and in-app browsers (LINE,
 * Facebook…) cannot be asked, so they get the steps instead.
 */

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
type Guide = "ios" | "android" | "inapp";

// Chrome offers its prompt once the page qualifies, often before anyone taps: keep it for the button.
let offered: InstallPrompt | null = null;
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault(); // our bar takes the place of Chrome's own mini bar
    offered = event as InstallPrompt;
  });
  window.addEventListener("appinstalled", () => hideBar(INSTALL_DONE_MS));
}

function hideBar(forMs: number) {
  try {
    window.localStorage.setItem(INSTALL_HIDE_KEY, String(Date.now() + forMs));
  } catch {
    // Still hidden for this visit.
  }
  delete document.documentElement.dataset.install;
}

const inLine = (ua: string) => /\bLine\//i.test(ua);

function guideFor(ua: string): Guide {
  if (inLine(ua) || /FBAN|FBAV|FB_IAB|Instagram|Messenger|TikTok|musical_ly|BytedanceWebview/i.test(ua)) return "inapp";
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  return "android";
}

/** LINE opens a link carrying openExternalBrowser=1 in the phone's own browser. */
function externalUrl() {
  const url = new URL(window.location.href);
  url.searchParams.set("openExternalBrowser", "1");
  return url.toString();
}

export function InstallBar() {
  const { t } = useI18n();
  const titleId = useId();
  const [guide, setGuide] = useState<Guide | null>(null);
  const [shown, setShown] = useState<Guide | null>(null);
  // Keep the last steps on screen while the sheet slides away.
  if (guide && guide !== shown) setShown(guide);

  async function add() {
    if (offered) {
      const prompt = offered;
      offered = null;
      await prompt.prompt();
      if ((await prompt.userChoice).outcome === "accepted") hideBar(INSTALL_DONE_MS);
      return;
    }
    setGuide(guideFor(navigator.userAgent));
  }

  return (
    <>
      <div className="install-bar border-b border-gold-700 bg-velvet-950">
        <div className="flex items-center gap-2 py-1.5 pr-3 pl-1">
          <button
            type="button"
            onClick={() => hideBar(INSTALL_DISMISS_MS)}
            className="grid size-11 shrink-0 place-items-center rounded-full text-mist transition-colors hover:text-cream"
            aria-label={t("ปิด")}
          >
            <X className="size-5" aria-hidden />
          </button>
          <Image src="/brand/icon-192.png" alt="" width={40} height={40} className="size-10 shrink-0 rounded-[0.625rem]" />
          <div className="min-w-0 flex-1 leading-snug">
            <p className="truncate text-sm font-semibold text-cream">{t("เพิ่มปุ่มลัดไว้หน้าจอมือถือ")}</p>
            <p className="truncate text-xs text-mist">{t("กดครั้งเดียว เข้าเว็บได้ทันที")}</p>
          </div>
          <button type="button" onClick={add} className="btn btn-gold shrink-0 px-3.5 text-sm">
            {t("เพิ่มปุ่มลัด")}
          </button>
        </div>
      </div>

      <Sheet open={guide !== null} onClose={() => setGuide(null)} titleId={titleId} title={t("เพิ่มปุ่มลัดไว้หน้าจอ")}>
        {shown ? <GuideSteps guide={shown} onDone={() => setGuide(null)} /> : null}
      </Sheet>
    </>
  );
}

/** A small framed glyph for the button a step names, drawn like the browser's own. */
const glyph = (icon: ReactNode) => (
  <span className="mx-0.5 inline-grid size-7 place-items-center rounded-lg border border-velvet-600 bg-velvet-950 align-middle text-cream">{icon}</span>
);

function GuideSteps({ guide, onDone }: { guide: Guide; onDone: () => void }) {
  const { t, rich } = useI18n();
  const steps: ReactNode[] =
    guide === "ios"
      ? [
          rich("กด {more} หรือปุ่มแชร์ {share} ที่แถบด้านล่างของ Safari", {
            more: glyph(<Ellipsis className="size-4" aria-hidden />),
            share: glyph(<Share className="size-4" aria-hidden />),
          }),
          rich("เลือก “เพิ่มไปยังหน้าจอโฮม” {add}", { add: glyph(<SquarePlus className="size-4" aria-hidden />) }),
          t("กด “เพิ่ม” เป็นอันเสร็จ"),
        ]
      : guide === "android"
        ? [
            rich("กดเมนู {menu} มุมขวาบนของ Chrome", { menu: glyph(<EllipsisVertical className="size-4" aria-hidden />) }),
            t("เลือก “เพิ่มลงในหน้าจอหลัก” หรือ “ติดตั้งแอป”"),
            t("กด “เพิ่ม” หรือ “ติดตั้ง”"),
          ]
        : [
            rich("แอปนี้เพิ่มปุ่มลัดไม่ได้ กดเมนู {more} มุมขวาบน", { more: glyph(<Ellipsis className="size-4" aria-hidden />) }),
            t("เลือก “เปิดในเบราว์เซอร์”"),
            t("แล้วกด “เพิ่มปุ่มลัด” อีกครั้ง"),
          ];

  return (
    <div className="text-[0.9375rem]">
      <ol className="flex flex-col gap-3.5">
        {steps.map((step, i) => (
          <li key={i} className="flex gap-3">
            <span className="grid size-7 shrink-0 place-items-center rounded-full border border-gold-600 text-sm font-semibold text-gold-300" aria-hidden>
              {i + 1}
            </span>
            <span className="pt-0.5 leading-relaxed text-pretty text-mist">{step}</span>
          </li>
        ))}
      </ol>
      <p className="mt-5 rounded-2xl border border-velvet-700 bg-velvet-950 px-4 py-3 text-sm leading-relaxed text-pretty text-mist">
        {t("ไอคอนจะอยู่บนหน้าจอมือถือ กดเข้าเว็บได้ทันทีเหมือนแอป")}
      </p>
      {guide === "inapp" && typeof navigator !== "undefined" && inLine(navigator.userAgent) ? (
        <a href={externalUrl()} className="btn btn-gold mt-6 w-full">
          <ExternalLink className="size-5" aria-hidden />
          {t("เปิดในเบราว์เซอร์")}
        </a>
      ) : (
        <button type="button" onClick={onDone} className="btn btn-outline mt-6 w-full">
          {t("เข้าใจแล้ว")}
        </button>
      )}
    </div>
  );
}
