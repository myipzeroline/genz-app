"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { useI18n } from "@/i18n/client";
import { dropPushAction, savePushAction } from "@/server/actions";
import { useSiteInfo } from "./site-info";
import { useAppState } from "./store";

/*
 * Phone notifications on this device. The browser keeps the subscription; the member it belongs to is noted
 * here too, so a phone another member signed in on shows notifications as off for them until they turn them on.
 *
 * States: "on"/"off"; "denied" (blocked in the browser's settings); "install" (iPhone: only an app added to
 * the home screen can get them); "inapp" (LINE and other in-app browsers can't); "unsupported"; "loading".
 */

export type PushState =
  "loading" | "unsupported" | "inapp" | "install" | "denied" | "off" | "on";

const OWNER = "pm-push-owner";

const inApp = (ua: string) =>
  /\bLine\/|FBAN|FBAV|FB_IAB|Instagram|Messenger|TikTok|musical_ly|BytedanceWebview/i.test(
    ua,
  );
const ios = (ua: string) =>
  /iPhone|iPad|iPod/.test(ua) ||
  (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
const standalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as { standalone?: boolean }).standalone === true;
const supported = () =>
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  "Notification" in window;

function keyBytes(key: string): Uint8Array<ArrayBuffer> {
  const raw = atob(
    key.replace(/-/g, "+").replace(/_/g, "/") +
      "===".slice((key.length + 3) % 4),
  );
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

const sameKey = (a: ArrayBuffer | null | undefined, key: string) => {
  if (!a) return false;
  const b = keyBytes(key);
  const x = new Uint8Array(a);
  return x.length === b.length && x.every((v, i) => v === b[i]);
};

async function existing(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.getRegistration("/");
  return (await reg?.pushManager.getSubscription()) ?? null;
}

function owner(): string | null {
  try {
    return localStorage.getItem(OWNER);
  } catch {
    return null;
  }
}

function setOwner(id: number | null) {
  try {
    if (id === null) localStorage.removeItem(OWNER);
    else localStorage.setItem(OWNER, String(id));
  } catch {
    // Private browsing: the state is read from the browser again next time.
  }
}

async function readState(
  key: string | null,
  memberId: number | null,
): Promise<PushState> {
  const ua = navigator.userAgent;
  if (!key) return "unsupported";
  if (inApp(ua)) return "inapp";
  if (!supported()) return ios(ua) && !standalone() ? "install" : "unsupported";
  if (Notification.permission === "denied") return "denied";
  const sub = await existing();
  if (
    !sub ||
    Notification.permission !== "granted" ||
    !sameKey(sub.options.applicationServerKey, key)
  )
    return "off";
  return memberId !== null && owner() === String(memberId) ? "on" : "off";
}

/** This device's notifications for the signed-in member, and the switch. */
export function usePush() {
  const key = useSiteInfo()?.pushKey ?? null;
  const memberId = useAppState().member?.id ?? null;
  const { t, locale } = useI18n();
  const [state, setState] = useState<PushState>("loading");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    void readState(key, memberId)
      .catch((): PushState => "unsupported")
      .then((s) => live && setState(s));
    return () => {
      live = false;
    };
  }, [key, memberId]);

  const enable = useCallback(async () => {
    if (!key || memberId === null) return false;
    setBusy(true);
    try {
      // Asked on the member's tap: browsers only show the question then.
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "off");
        return false;
      }
      const reg = await navigator.serviceWorker.register("/sw.js", {
        scope: "/",
      });
      await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      // A subscription made with another key can't receive ours.
      if (sub && !sameKey(sub.options.applicationServerKey, key)) {
        await sub.unsubscribe();
        sub = null;
      }
      sub ??= await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyBytes(key),
      });
      const r = await savePushAction({ subscription: sub.toJSON(), locale });
      if (!r.ok) {
        toast.error(t(r.message, r.vars));
        return false;
      }
      setOwner(memberId);
      setState("on");
      toast.success(t("เปิดแจ้งเตือนแล้ว"), {
        description: t("เงินเข้าหรือถอนสำเร็จเมื่อไร มือถือจะเด้งบอกทันที"),
      });
      return true;
    } catch {
      toast.error(t("เปิดแจ้งเตือนไม่สำเร็จ ลองใหม่อีกครั้ง"));
      return false;
    } finally {
      setBusy(false);
    }
  }, [key, memberId, locale, t]);

  const disable = useCallback(async () => {
    setBusy(true);
    try {
      const sub = await existing();
      if (sub) {
        await dropPushAction(sub.endpoint);
        await sub.unsubscribe();
      }
      setOwner(null);
      setState("off");
    } catch {
      toast.error(t("ปิดแจ้งเตือนไม่สำเร็จ ลองใหม่อีกครั้ง"));
    } finally {
      setBusy(false);
    }
  }, [t]);

  return { state, busy, enable, disable };
}

/**
 * Signing out on this device: its subscription goes with the session (the server forgets it with the
 * sign-out; this browser forgets it here), so the next person on the phone gets none of the member's news.
 */
export async function leaveDevice(): Promise<string | undefined> {
  try {
    if (!supported()) return undefined;
    const sub = await existing();
    if (!sub) return undefined;
    setOwner(null);
    const endpoint = sub.endpoint;
    void sub.unsubscribe().catch(() => undefined);
    return endpoint;
  } catch {
    return undefined;
  }
}
