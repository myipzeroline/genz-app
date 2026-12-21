import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { q1 } from "@/server/db";

/*
 * The site's colour theme, chosen on the back office's ธีมสี page (settings key "theme"). Each theme's
 * colours live in globals.css under :root[data-theme]; galaxy (ม่วงกาแล็กซี), the logo's violet, cyan and
 * gold, is Genz789's house look.
 */
export const THEMES = ["galaxy", "midnight", "silk", "ruby", "royal", "emerald", "sapphire", "onyx", "arena", "vegas", "ocean", "cyber", "temple", "classic", "champagne", "royalgold", "antique", "modern", "yellow", "pink", "lime", "blue", "gray"] as const;
export type ThemeId = (typeof THEMES)[number];
export const DEFAULT_THEME: ThemeId = "galaxy";

/** The phone browser's bar colour for each theme: its darkest velvet. */
export const THEME_BAR: Record<ThemeId, string> = {
  galaxy: "#100b20",
  midnight: "#0b1220",
  silk: "#1f0310",
  ruby: "#140606",
  royal: "#0f0612",
  emerald: "#010e07",
  sapphire: "#040a17",
  onyx: "#0d0907",
  arena: "#02081e",
  vegas: "#0b0718",
  ocean: "#000d13",
  cyber: "#070a12",
  temple: "#020e05",
  classic: "#080808",
  champagne: "#181818",
  royalgold: "#0d0d0d",
  antique: "#171310",
  modern: "#12151a",
  yellow: "#0b0a07",
  pink: "#1d0411",
  lime: "#021102",
  blue: "#030c26",
  gray: "#181a1b",
};

const isThemeId = (v: unknown): v is ThemeId => (THEMES as readonly unknown[]).includes(v);

/**
 * The theme staff chose: the house look when none is chosen, an unknown one is stored, or the database
 * cannot be reached. Cached like the rest of the site's settings: the back office tells this site the moment
 * staff choose another (api/revalidate), and without that a new choice still shows within a minute.
 */
export async function getThemeId(): Promise<ThemeId> {
  "use cache";
  cacheTag("settings");
  cacheLife("minutes");
  try {
    const row = await q1<{ value: string }>("SELECT `value` FROM settings WHERE `key` = 'theme'");
    const id = row ? (JSON.parse(row.value) as { id?: unknown } | null)?.id : undefined;
    return isThemeId(id) ? id : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}
