"use client";

import { Copy, ExternalLink } from "lucide-react";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { useI18n } from "@/i18n/client";
import { chromeIntent, externalUrl, isInApp } from "@/lib/in-app";

const never = () => () => {};
const detect = () => (window.matchMedia("(display-mode: standalone)").matches ? false : isInApp(navigator.userAgent));

/**
 * Inside an app's own browser the site is replaced by one screen that sends the visitor to Chrome or
 * Safari. LINE leaves by itself; other apps on Android by the button; on iPhone most apps allow no
 * link out, so the steps and a copy button are there.
 */
export function InAppGate({ children }: { children: ReactNode }) {
  const blocked = useSyncExternalStore(never, detect, () => false);
  return blocked ? <Gate /> : children;
}

function Gate() {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const ua = navigator.userAgent;
  const target = externalUrl(window.location.href);
  const line = /\bLine\//i.test(ua);
  const android = /Android/i.test(ua);
  const open = line ? target.href : android ? chromeIntent(target) : null;

  useEffect(() => {
    // Once only: a LINE that stayed here despite the mark must not reload forever.
    if (/\bLine\//i.test(navigator.userAgent) && !new URL(window.location.href).searchParams.has("openExternalBrowser")) {
      window.location.replace(externalUrl(window.location.href).href);
    }
  }, []);

  const copy = () => {
    navigator.clipboard?.writeText(target.href).then(
      () => setCopied(true),
      () => {},
    );
  };

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-5 px-6 py-10 text-center">
      <h1 className="font-display text-2xl text-balance text-cream">{t("เปิดในเบราว์เซอร์เพื่อเข้าเล่น")}</h1>
      <p className="leading-relaxed text-pretty text-mist">
        {t("เบราว์เซอร์ในแอปนี้เข้าเล่นได้ไม่สมบูรณ์ กรุณาเปิดด้วย {browser}", { browser: android ? "Chrome" : "Safari" })}
      </p>
      {open ? (
        <a href={open} className="btn btn-gold btn-lg w-full">
          <ExternalLink className="size-5" aria-hidden />
          {t("เปิดในเบราว์เซอร์")}
        </a>
      ) : null}
      <p className="text-sm leading-relaxed text-pretty text-mist">{t("ถ้าไม่เปิด ให้กดเมนู ⋯ หรือปุ่มเข็มทิศของแอป แล้วเลือก “เปิดในเบราว์เซอร์”")}</p>
      <button type="button" onClick={copy} className="btn btn-outline w-full">
        <Copy className="size-5" aria-hidden />
        {copied ? t("คัดลอกแล้ว") : t("คัดลอกลิงก์")}
      </button>
      <p className="text-xs break-all text-mist select-all">{target.href}</p>
    </main>
  );
}
