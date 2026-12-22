"use client";

import { Download, LoaderCircle, QrCode, Share2 } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { toast } from "sonner";
import { useArt } from "@/lib/theme-art-context";
import builtInLogo from "@/assets/brand/default-logo.webp";
import { useI18n } from "@/i18n/client";
import { cardBlob, drawInviteCard, pageFonts } from "@/lib/invite-card";
import { imageSrc } from "@/lib/media-ref";
import { SITE } from "@/lib/site";
import { useSiteInfo } from "@/lib/site-info";
import { Sheet } from "../sheet";

type Card = { url: string; file: File };

/**
 * The member's invite card: a picture with their QR code and invite code, in their language, to post in a
 * group or a story where links don't travel. A friend who scans it lands on the sign-up with the code kept.
 */
export function InviteCardButton({
  link,
  code,
}: {
  link: string;
  code: string;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="btn btn-outline mt-3 min-h-11 w-full"
      >
        <QrCode className="size-5" aria-hidden />
        {t("การ์ดชวนเพื่อน (QR)")}
      </button>
      <InviteCardSheet
        open={open}
        onClose={() => setOpen(false)}
        link={link}
        code={code}
      />
    </>
  );
}

function InviteCardSheet({
  open,
  onClose,
  link,
  code,
}: {
  open: boolean;
  onClose: () => void;
  link: string;
  code: string;
}) {
  const { t } = useI18n();
  const site = useSiteInfo();
  const titleId = useId();
  const [card, setCard] = useState<Card | null>(null);
  const [failed, setFailed] = useState(false);
  // Staff's uploaded logo; else their name set as a wordmark ("" here); else the built-in mark (same-origin, so the canvas can be saved)
  const brandLogo = imageSrc(site?.brand.logo, 1200) ?? (site?.brand.name ? "" : builtInLogo.src);
  const brandName = site?.brand.name || SITE.name;
  // The card's art in the theme's paint (same-origin files, so the canvas can still be saved).
  const giftsArt = useArt("gifts").src;
  const coinsArt = useArt("coins").src;
  const host = link.replace(/^https?:\/\//, "").split("/")[0];

  // Drawn once the sheet opens (the QR library loads then), in the page's language and fonts.
  useEffect(() => {
    if (!open || card) return;
    let gone = false;
    const make = async (logo: string) => {
      const canvas = await drawInviteCard({
        format: "story",
        logo,
        brand: brandName,
        art: { left: giftsArt, right: coinsArt },
        headline: t("มาเล่นด้วยกัน!"),
        sub: t("สแกน QR เพื่อสมัคร แล้วเข้าเล่นได้ทันที"),
        link,
        code,
        codeLabel: t("รหัสชวนเพื่อน"),
        site: host,
        fonts: pageFonts(),
      });
      return cardBlob(canvas);
    };
    // The logo; the site's name set as a wordmark only if the picture can't be drawn.
    (brandLogo ? make(brandLogo).catch(() => make("")) : make(""))
      .then((blob) => {
        if (gone) return;
        setCard({
          url: URL.createObjectURL(blob),
          file: new File([blob], `invite-${code}.png`, { type: "image/png" }),
        });
      })
      .catch(() => !gone && setFailed(true));
    return () => {
      gone = true;
    };
  }, [open, card, brandLogo, brandName, code, host, link, t, giftsArt, coinsArt]);

  useEffect(
    () => () => (card ? URL.revokeObjectURL(card.url) : undefined),
    [card],
  );

  const canShare =
    !!card &&
    typeof navigator !== "undefined" &&
    !!navigator.canShare?.({ files: [card.file] });

  async function share() {
    if (!card) return;
    try {
      await navigator.share({ files: [card.file], text: link });
    } catch (error) {
      if ((error as Error).name !== "AbortError")
        toast.error(t("แชร์ไม่สำเร็จ"), {
          description: t("กดบันทึกรูป แล้วส่งรูปจากแกลเลอรีแทนได้"),
        });
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      titleId={titleId}
      title={t("การ์ดชวนเพื่อน")}
    >
      <p className="-mt-1 text-sm text-mist">
        {t("โพสต์รูปนี้ในกลุ่มหรือสตอรี่ เพื่อนสแกน QR แล้วสมัคร จะเป็นเพื่อนที่คุณชวนทันที")}
      </p>
      <div className="mx-auto mt-4 aspect-[4/5] w-full max-w-[19rem] overflow-hidden rounded-2xl border border-velvet-700 bg-velvet-950">
        {card ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={card.url}
            alt={t("การ์ดชวนเพื่อนพร้อม QR รหัส {code}", { code })}
            className="size-full object-cover"
          />
        ) : (
          <div className="grid size-full place-items-center p-6 text-center text-sm text-mist">
            {failed ? (
              t("สร้างการ์ดไม่สำเร็จ ลองปิดแล้วเปิดใหม่อีกครั้ง")
            ) : (
              <span className="inline-flex items-center gap-2">
                <LoaderCircle
                  className="size-5 animate-spin motion-reduce:animate-none"
                  aria-hidden
                />
                {t("กำลังสร้างการ์ด…")}
              </span>
            )}
          </div>
        )}
      </div>
      <div className="mt-4 grid gap-2">
        {canShare ? (
          <button
            type="button"
            onClick={share}
            className="btn btn-gold min-h-12 w-full"
          >
            <Share2 className="size-5" aria-hidden />
            {t("แชร์รูป")}
          </button>
        ) : null}
        <a
          href={card?.url}
          download={card?.file.name}
          aria-disabled={!card}
          className={
            canShare
              ? "btn btn-outline min-h-12 w-full aria-disabled:pointer-events-none aria-disabled:opacity-50"
              : "btn btn-gold min-h-12 w-full aria-disabled:pointer-events-none aria-disabled:opacity-50"
          }
        >
          <Download className="size-5" aria-hidden />
          {t("บันทึกรูป")}
        </a>
      </div>
    </Sheet>
  );
}
