"use client";

import type { ReactNode } from "react";
import { useUI } from "@/lib/ui";

export function ContactButton({ className, children }: { className?: string; children: ReactNode }) {
  const { openContact } = useUI();
  return (
    <button type="button" onClick={openContact} className={className}>
      {children}
    </button>
  );
}
