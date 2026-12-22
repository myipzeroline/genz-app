import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { q1 } from "@/server/db";
import { readSeasons, seasonNow } from "@/lib/seasons";

/*
 * The site's colour theme, chosen on the back office's ธีมสี page (settings key "theme"). Each theme's
 * colours live in globals.css under :root[data-theme] and its moving light in components/theme-fx;
 * galaxy (ม่วงกาแล็กซี), the logo's violet, cyan and gold, is Genz789's house look. Christmas and the New
 * Year are holiday themes: they show between the days staff set (lib/seasons), then the chosen theme returns.
 */
export const THEMES = ["galaxy", "ruby", "vegas", "yellow", "classic", "arena", "ocean", "cyber", "temple", "modern", "pink", "christmas", "newyear"] as const;
export type ThemeId = (typeof THEMES)[number];
export const DEFAULT_THEME: ThemeId = "galaxy";

/**
 * Themes there were before the set was narrowed to ones that look clearly apart (2026-12-22): a site
 * still set to one shows the nearest theme kept. The back office maps them the same way.
 */
export const RETIRED_THEMES: Readonly<Record<string, ThemeId>> = {
  midnight: "arena",
  sapphire: "arena",
  blue: "arena",
  royal: "vegas",
  silk: "ruby",
  emerald: "temple",
  lime: "temple",
  onyx: "classic",
  champagne: "classic",
  royalgold: "classic",
  antique: "classic",
  gray: "modern",
};

/** The phone browser's bar colour for each theme: its darkest velvet. */
export const THEME_BAR: Record<ThemeId, string> = {
  galaxy: "#100b20",
  ruby: "#140606",
  vegas: "#110512",
  yellow: "#100b05",
  classic: "#080808",
  arena: "#02081e",
  ocean: "#000d13",
  cyber: "#070a12",
  temple: "#020e05",
  modern: "#12151a",
  pink: "#1d0411",
  christmas: "#000d07",
  newyear: "#06080f",
};

const isThemeId = (v: unknown): v is ThemeId => (THEMES as readonly unknown[]).includes(v);

/** A stored theme as one of today's: a retired one as the nearest kept, anything else as the house look. */
export const themeOf = (v: unknown): ThemeId => (isThemeId(v) ? v : typeof v === "string" && v in RETIRED_THEMES ? RETIRED_THEMES[v] : DEFAULT_THEME);

/**
 * The theme showing now: a holiday theme between its days, else the one staff chose (the house look when none
 * is chosen or the database cannot be reached). Cached like the rest of the site's settings: the back office
 * tells this site the moment staff change either (api/revalidate); a holiday begins and ends within minutes
 * of midnight.
 */
export async function getThemeId(): Promise<ThemeId> {
  "use cache";
  cacheTag("settings");
  cacheLife("minutes");
  try {
    const row = await q1<{ value: string }>("SELECT `value` FROM settings WHERE `key` = 'theme'");
    const stored = row ? (JSON.parse(row.value) as { id?: unknown; seasons?: unknown } | null) : null;
    return seasonNow(readSeasons(stored?.seasons), Date.now()) ?? themeOf(stored?.id);
  } catch {
    return seasonNow(readSeasons(undefined), Date.now()) ?? DEFAULT_THEME;
  }
}
