"use client";

import { X } from "lucide-react";
import Image, { type StaticImageData } from "next/image";
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { useI18n } from "@/i18n/client";
import { cx } from "@/lib/format";

type SheetProps = {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  titleId: string;
  children: ReactNode;
  /** Painted scene across the top of the sheet; the title settles onto its faded lower edge */
  art?: StaticImageData;
  artPosition?: string;
  /**
   * A centred banner (the logo) standing on the art's faded lower edge, like a game's title screen.
   * The title then sits centred under it and the close button moves up onto the art.
   */
  hero?: ReactNode;
  /**
   * A bar in the title's place, beside the close button (tabs between sibling sheets); the title is then
   * read by screen readers only.
   */
  bar?: ReactNode;
  /** Full height whatever it holds (sheets that switch what they show between tabs stay put) */
  full?: boolean;
};

/** Sheets open at once (an activity's rules over the activity): the page stays still until the last one closes. */
let openSheets = 0;

/**
 * Bottom sheet built on the native <dialog>: focus trap, Escape to close and
 * top-layer stacking come from the browser.
 */
export function Sheet({ open, onClose, title, titleId, children, art, artPosition, hero, bar, full }: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  // The dialog's close event also fires when this component closes it because `open` went false (another
  // sheet took over, e.g. sign-in → contact). Only a close the member made (Escape) is reported: passing
  // ours on as well would close the sheet that just opened.
  const openRef = useRef(open);
  const { t } = useI18n();

  useEffect(() => {
    openRef.current = open;
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    openSheets += 1;
    root.dataset.sheet = "open";
    return () => {
      openSheets = Math.max(0, openSheets - 1);
      if (openSheets === 0) delete root.dataset.sheet;
    };
  }, [open]);

  // Next.js keeps visited pages mounted but hidden; close the dialog when that happens.
  useLayoutEffect(() => {
    const dialog = ref.current;
    return () => dialog?.close();
  }, []);

  const handle = "mx-auto h-1 w-10 rounded-full";

  return (
    <dialog
      ref={ref}
      className={cx("sheet", full && "sheet-full")}
      aria-labelledby={titleId}
      onClose={() => {
        if (openRef.current) onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className={cx("sheet-scroll", hero ? "relative" : null)}>
        {art ? (
          <div className="sheet-art" style={{ aspectRatio: `${art.width} / ${art.height}` }}>
            <Image
              src={art}
              alt=""
              fill
              sizes="(min-width: 30rem) 30rem, 100vw"
              placeholder={art.blurDataURL ? "blur" : "empty"}
              draggable={false}
              className="object-cover"
              style={{ objectPosition: artPosition }}
            />
            <div className={cx(handle, "relative mt-2.5 bg-cream/70 shadow-[0_1px_2px_oklch(0.08_0.02_18/0.6)]")} aria-hidden />
          </div>
        ) : (
          <div className={cx(handle, "mt-2.5 mb-1 bg-velvet-700")} aria-hidden />
        )}
        {hero ? (
          <>
            <button
              type="button"
              onClick={onClose}
              className="absolute top-3 right-3 z-10 grid size-11 place-items-center rounded-full bg-velvet-950/60 text-cream transition-colors hover:bg-velvet-950/80"
              aria-label={t("ปิด")}
            >
              <X className="size-5" aria-hidden />
            </button>
            <div className={cx("sheet-hero", !art && "mt-4")}>
              {hero}
              <h2 id={titleId} className="mt-1 font-display text-[1.125rem] leading-snug text-balance text-cream">
                {title}
              </h2>
            </div>
          </>
        ) : (
          <div className={cx("flex items-center justify-between gap-3 pb-3", art && "sheet-art-title")}>
            <h2 id={titleId} className={bar ? "sr-only" : "font-display text-[1.3125rem] leading-tight text-cream"}>
              {title}
            </h2>
            {bar ? <div className="min-w-0 flex-1">{bar}</div> : null}
            <button
              type="button"
              onClick={onClose}
              className={cx(
                "-mr-2 grid size-11 shrink-0 place-items-center rounded-full text-mist transition-colors hover:bg-velvet-800 hover:text-cream",
                art && "bg-velvet-950/60 text-cream",
              )}
              aria-label={t("ปิด")}
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>
        )}
        {children}
      </div>
    </dialog>
  );
}
