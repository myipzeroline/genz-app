"use client";

import { Copy, Download, Eye, EyeOff, KeyRound, LoaderCircle, RefreshCw } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { popup } from "@/lib/popup";
import { useI18n } from "@/i18n/client";
import { cx } from "@/lib/format";
import { useSiteInfo } from "@/lib/site-info";
import { sessionEnded, setMember, useAppState } from "@/lib/store";
import { gameAccountAction, gamePasswordAction, resetGamePasswordAction } from "@/server/actions";

/**
 * The member's pussy888 sign-in for the app: the username pussy888 gave them and the password this
 * site keeps for them, with copy buttons and the app download links staff set in the back office.
 * `compact` keeps just the sign-in, for screens that show their own ways into the game; resetting the
 * password and the credit rate stay on the full card (account sheet, wallet).
 */
export function GameAccountCard({ className, compact = false }: { className?: string; compact?: boolean }) {
  const { member } = useAppState();
  const site = useSiteInfo();
  const { t } = useI18n();
  const [password, setPassword] = useState<string | null>(null);
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState<"show" | "reset" | "create" | null>(null);

  if (!member) return null;

  /** A refusal: signed out elsewhere gets its own popup, anything else says what could not be done. */
  function failed(r: { message: string; vars?: Record<string, string | number>; login?: boolean }, title: string) {
    if (r.login) void sessionEnded();
    else popup.error({ title, message: t(r.message, r.vars) });
  }

  async function copy(text: string, what: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(t("คัดลอก{what}แล้ว", { what: t(what) }));
    } catch {
      toast.error(t("คัดลอกไม่สำเร็จ"));
    }
  }

  async function reveal() {
    if (password) {
      setShown((s) => !s);
      return;
    }
    setBusy("show");
    try {
      const r = await gamePasswordAction();
      if (!r.ok) failed(r, t("ดูรหัสผ่านไม่ได้"));
      else {
        setPassword(r.data.password);
        setShown(true);
      }
    } finally {
      setBusy(null);
    }
  }

  async function reset() {
    if (!window.confirm(t("ตั้งรหัสผ่านเกมใหม่? รหัสเดิมจะใช้เข้าแอป pussy888 ไม่ได้อีก"))) return;
    setBusy("reset");
    try {
      const r = await resetGamePasswordAction({});
      if (!r.ok) failed(r, t("ตั้งรหัสผ่านใหม่ไม่สำเร็จ"));
      else {
        setPassword(r.data.password);
        setShown(true);
        popup.success({
          mood: "happy",
          title: t("ตั้งรหัสผ่านเกมใหม่แล้ว"),
          message: t("ใช้รหัสใหม่นี้เข้าแอป pussy888"),
          detail: { label: t("รหัสผ่านใหม่"), text: r.data.password },
        });
      }
    } finally {
      setBusy(null);
    }
  }

  async function create() {
    setBusy("create");
    try {
      const r = await gameAccountAction();
      if (!r.ok) failed(r, t("สร้างบัญชีเกมไม่สำเร็จ"));
      else {
        setMember(r.member);
        popup.success({ mood: "happy", title: t("บัญชีเกมพร้อมแล้ว"), message: t("ดูยูสเซอร์และรหัสผ่านได้ที่นี่ แล้วเข้าเล่นในแอป pussy888 ได้เลย") });
      }
    } finally {
      setBusy(null);
    }
  }

  return (
    <section aria-label={t("บัญชีเกม pussy888")} className={cx("rounded-2xl border border-gold-700 bg-velvet-950 p-4", className)}>
      <p className="flex items-center gap-2 text-sm font-semibold text-gold-300">
        <KeyRound className="size-4" aria-hidden />
        {t("ยูสเซอร์และรหัสผ่านเข้าแอป pussy888")}
      </p>
      {member.game ? (
        <>
          <dl className="mt-3 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2 rounded-xl bg-velvet-900 py-1 pr-1 pl-3">
              <dt className="text-sm text-mist">{t("ยูสเซอร์")}</dt>
              <dd className="flex items-center gap-1">
                <span className="font-mono text-lg font-semibold tracking-wide text-cream">{member.game.username}</span>
                <button type="button" onClick={() => copy(member.game!.username, "ยูสเซอร์")} className="grid size-11 place-items-center rounded-xl text-mist hover:text-cream" aria-label={t("คัดลอกยูสเซอร์")}>
                  <Copy className="size-4" aria-hidden />
                </button>
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2 rounded-xl bg-velvet-900 py-1 pr-1 pl-3">
              <dt className="text-sm text-mist">{t("รหัสผ่าน")}</dt>
              <dd className="flex items-center gap-1">
                <span className="font-mono text-lg font-semibold tracking-wide text-cream">{shown && password ? password : "••••••••"}</span>
                <button type="button" onClick={reveal} disabled={busy !== null} className="grid size-11 place-items-center rounded-xl text-mist hover:text-cream" aria-label={shown ? t("ซ่อนรหัสผ่าน") : t("แสดงรหัสผ่าน")}>
                  {busy === "show" ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : shown ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
                </button>
                {password ? (
                  <button type="button" onClick={() => copy(password, "รหัสผ่าน")} className="grid size-11 place-items-center rounded-xl text-mist hover:text-cream" aria-label={t("คัดลอกรหัสผ่าน")}>
                    <Copy className="size-4" aria-hidden />
                  </button>
                ) : null}
              </dd>
            </div>
          </dl>
          {!member.game.active ? <p className="mt-2 text-sm text-coral">{t("บัญชีเกมถูกล็อก กรุณาติดต่อแอดมิน")}</p> : null}
          {compact ? null : (
            <button type="button" onClick={reset} disabled={busy !== null} className="btn btn-ghost mt-2 min-h-11 w-full text-sm">
              {busy === "reset" ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <RefreshCw className="size-4" aria-hidden />}
              {t("ตั้งรหัสผ่านเกมใหม่")}
            </button>
          )}
          {!compact && (site?.androidUrl || site?.iosUrl) ? (
            <div className="mt-2 grid grid-cols-2 gap-2">
              {site.androidUrl ? (
                <a href={site.androidUrl} target="_blank" rel="noopener noreferrer" className="btn btn-outline min-h-11 text-sm">
                  <Download className="size-4" aria-hidden />
                  Android
                </a>
              ) : null}
              {site.iosUrl ? (
                <a href={site.iosUrl} target="_blank" rel="noopener noreferrer" className="btn btn-outline min-h-11 text-sm">
                  <Download className="size-4" aria-hidden />
                  iPhone
                </a>
              ) : null}
            </div>
          ) : null}
          {compact ? null : (
            <p className="mt-3 text-xs leading-relaxed text-dust">
              {t("1 เครดิตในแอป = {baht} บาท ฝาก ฿100 จะเห็นในแอป {credits} เครดิต", {
                baht: site?.bahtPerCredit ?? 10,
                credits: 100 / (site?.bahtPerCredit ?? 10),
              })}
            </p>
          )}
        </>
      ) : (
        <>
          <p className="mt-2 text-sm text-mist">{t("ยังไม่มีบัญชีเกม กดสร้างเพื่อรับยูสเซอร์และรหัสผ่าน")}</p>
          <button type="button" onClick={create} disabled={busy !== null} className="btn btn-gold mt-3 w-full">
            {busy === "create" ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <KeyRound className="size-5" aria-hidden />}
            {t("สร้างบัญชีเกม")}
          </button>
        </>
      )}
    </section>
  );
}
