"use client";

import { useEffect, type ReactNode } from "react";
import { MOTION_EVENT, MOTION_STORAGE_KEY } from "@/lib/motion-script";
import { UIProvider } from "@/lib/ui";

export function Providers({ children }: { children: ReactNode }) {
  // Pages rendered in the browser (such as the 404) skip the inline head script; re-apply a saved choice here.
  useEffect(() => {
    try {
      const root = document.documentElement;
      if (localStorage.getItem(MOTION_STORAGE_KEY) === "reduced" && root.dataset.motion !== "reduced") {
        root.dataset.motion = "reduced";
        window.dispatchEvent(new Event(MOTION_EVENT));
      }
    } catch {
      // Storage unavailable: the OS setting still applies.
    }
  }, []);

  return <UIProvider>{children}</UIProvider>;
}
