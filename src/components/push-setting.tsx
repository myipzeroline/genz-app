"use client";

import { BellRing, LoaderCircle } from "lucide-react";
import { useId } from "react";
import { useI18n } from "@/i18n/client";
import { cx } from "@/lib/format";
import { usePush, type PushState } from "@/lib/push";

/** What the member faces on this device, when the switch can't help. */
const HINT: Partial<Record<PushState, string>> = {
  install:
    "บน iPhone ให้เพิ่มเว็บไว้ที่หน้าจอโฮมก่อน (ปุ่มแชร์ แล้วเลือก “เพิ่มไปยังหน้าจอโฮม”) แล้วเปิดจากไอคอน จึงเปิดแจ้งเตือนได้",
  inapp:
    "แอปที่เปิดลิงก์อยู่ส่งแจ้งเตือนไม่ได้ เปิดเว็บใน Chrome หรือ Safari แล้วเปิดแจ้งเตือนจากที่นั่น",
  denied:
    "เบราว์เซอร์ปิดแจ้งเตือนของเว็บนี้ไว้ เปิดสิทธิ์แจ้งเตือนในการตั้งค่าเบราว์เซอร์ก่อน แล้วกลับมากดอีกครั้ง",
  unsupported: "เบราว์เซอร์นี้ยังรับแจ้งเตือนไม่ได้ ลองเปิดเว็บด้วย Chrome หรือ Safari",
};

/** The account sheet's switch for phone notifications on this device. */
export function PushSetting({ className }: { className?: string }) {
  const { t } = useI18n();
  const labelId = useId();
  const { state, busy, enable, disable } = usePush();
  if (state === "loading") return null;
  const on = state === "on";
  const usable = state === "on" || state === "off";
  const hint = HINT[state];

  return (
    <div
      className={cx(
        "rounded-2xl border border-velvet-700 bg-velvet-950 px-4 py-3",
        className,
      )}
    >
      <div className="flex items-center gap-3">
        <BellRing className="size-5 shrink-0 text-gold-300" aria-hidden />
        <div className="min-w-0 flex-1">
          <p id={labelId} className="text-[0.9375rem] font-semibold text-cream">
            {t("แจ้งเตือนบนมือถือ")}
          </p>
          <p className="text-xs text-mist">
            {on
              ? t("เปิดอยู่ เงินเข้าหรือถอนสำเร็จจะเด้งบอกทันที")
              : t("รู้ทันทีเมื่อเงินเข้า ถอนสำเร็จ หรือมีโปรใหม่")}
          </p>
        </div>
        {usable ? (
          <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-labelledby={labelId}
            disabled={busy}
            onClick={() => void (on ? disable() : enable())}
            className={cx(
              "relative inline-flex h-8 w-14 shrink-0 items-center rounded-full border transition-colors disabled:opacity-60",
              on
                ? "border-gold-500 bg-gold-400"
                : "border-velvet-600 bg-velvet-800",
            )}
          >
            <span
              className={cx(
                "grid size-6 place-items-center rounded-full bg-cream shadow transition-transform motion-reduce:transition-none",
                on ? "translate-x-[1.625rem]" : "translate-x-[0.1875rem]",
              )}
            >
              {busy ? (
                <LoaderCircle
                  className="size-3.5 animate-spin text-velvet-900"
                  aria-hidden
                />
              ) : null}
            </span>
          </button>
        ) : null}
      </div>
      {hint ? (
        <p className="mt-2 text-xs leading-relaxed text-mist">{t(hint)}</p>
      ) : null}
    </div>
  );
}

/**
 * While a deposit waits: an offer to be told the moment it's credited, on devices that can be and where
 * notifications are off. Gone once they're on.
 */
export function PushNudge({ className }: { className?: string }) {
  const { t } = useI18n();
  const { state, busy, enable } = usePush();
  if (state !== "off") return null;
  return (
    <div
      className={cx(
        "flex items-center gap-3 rounded-2xl border border-gold-700/60 bg-velvet-950 px-4 py-3",
        className,
      )}
    >
      <BellRing className="size-5 shrink-0 text-gold-300" aria-hidden />
      <p className="min-w-0 flex-1 text-sm text-mist">
        {t("เปิดแจ้งเตือน มือถือจะเด้งบอกทันทีเมื่อเงินเข้า")}
      </p>
      <button
        type="button"
        onClick={() => void enable()}
        disabled={busy}
        className="btn btn-outline min-h-10 shrink-0 px-3 text-sm"
      >
        {busy ? (
          <LoaderCircle className="size-4 animate-spin" aria-hidden />
        ) : null}
        {t("เปิดแจ้งเตือน")}
      </button>
    </div>
  );
}
