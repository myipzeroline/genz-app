"use client";

import { createContext, use, type ReactNode } from "react";
import type { SiteInfo } from "@/server/public";

/** The back office's settings every screen may need (limits, activity rules, contact), from the root layout. */
const SiteInfoContext = createContext<SiteInfo | null>(null);

export function SiteInfoProvider({ value, children }: { value: SiteInfo | null; children: ReactNode }) {
  return <SiteInfoContext value={value}>{children}</SiteInfoContext>;
}

/** Null only when the database could not be read when the page was built. */
export function useSiteInfo() {
  return use(SiteInfoContext);
}

/** Satang as the screens show baht: 12345 → 123.45 */
export const toBaht = (satang: number) => satang / 100;

/** LINE chat link for an id like "@pussykh". */
export const lineChatUrl = (lineId: string) => `https://line.me/R/ti/p/${encodeURIComponent(lineId)}`;
