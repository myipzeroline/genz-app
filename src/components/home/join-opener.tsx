"use client";

import { useEffect } from "react";
import { useAppState } from "@/lib/store";
import { useUI } from "@/lib/ui";

/** A referral link lands on "/?join=1": open the sign-up sheet for guests, then tidy the address. */
export function JoinOpener() {
  const { member, loaded } = useAppState();
  const { openAuth } = useUI();
  useEffect(() => {
    if (!loaded) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("join") !== "1") return;
    url.searchParams.delete("join");
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    if (!member) openAuth("register");
  }, [loaded, member, openAuth]);
  return null;
}
