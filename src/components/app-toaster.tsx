"use client";

import { useEffect, useRef } from "react";
import { Toaster } from "sonner";

/**
 * Toasts in the browser's top layer: a sheet or popup is a modal <dialog> up there, and anything outside the
 * top layer (a plain fixed element) would sit behind it unseen. The layer is a manual popover covering the
 * screen without catching taps; each time a toast comes or goes it is raised again, above whatever dialog
 * opened since. Without popover support the toasts stay where they were.
 */
export function AppToaster() {
  const layer = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = layer.current;
    if (!el || typeof el.showPopover !== "function") return;
    const raise = () => {
      try {
        if (el.matches(":popover-open")) el.hidePopover();
        el.showPopover();
      } catch {
        // already shown in this frame, or the document is going away
      }
    };
    raise();
    const watch = new MutationObserver(raise);
    watch.observe(el, { childList: true, subtree: true });
    return () => watch.disconnect();
  }, []);

  return (
    <div ref={layer} popover="manual" className="toast-layer">
      <Toaster
        position="top-center"
        theme="dark"
        offset={72}
        mobileOffset={72}
        gap={8}
        visibleToasts={3}
        toastOptions={{
          style: {
            background: "var(--color-velvet-850)",
            border: "1px solid var(--color-gold-700)",
            color: "var(--color-cream)",
            fontFamily: "var(--font-sans)",
            fontSize: "0.9375rem",
            borderRadius: "1rem",
          },
          classNames: { description: "text-mist!" },
        }}
      />
    </div>
  );
}
