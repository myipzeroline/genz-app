export const LOCALES = ["th", "en", "lo", "km", "my", "zh"] as const;
export type Locale = (typeof LOCALES)[number];

/** Thai is the default and keeps unprefixed URLs; the others live under /en, /lo, /km, /my (Burmese) and /zh (Simplified Chinese). */
export const DEFAULT_LOCALE = "th" satisfies Locale;

/** Remembers the visitor's choice; the proxy reads it for unprefixed URLs. */
export const LOCALE_COOKIE = "genz_locale";

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

/**
 * Each language's own name, its badge, its Open Graph locale, and the tag the page declares (`lang`, `hreflang`):
 * Chinese is declared Simplified (zh-Hans), so phones pick their Simplified Chinese faces for it.
 */
export const LOCALE_INFO: Record<Locale, { native: string; code: string; ogLocale: string; tag: string }> = {
  th: { native: "ไทย", code: "TH", ogLocale: "th_TH", tag: "th" },
  en: { native: "English", code: "EN", ogLocale: "en_US", tag: "en" },
  lo: { native: "ລາວ", code: "LO", ogLocale: "lo_LA", tag: "lo" },
  km: { native: "ខ្មែរ", code: "KM", ogLocale: "km_KH", tag: "km" },
  my: { native: "မြန်မာ", code: "MY", ogLocale: "my_MM", tag: "my" },
  zh: { native: "中文", code: "ZH", ogLocale: "zh_CN", tag: "zh-Hans" },
};

/** Public URL of an app path in a locale: localizePath("lo", "/wallet") -> "/lo/wallet" */
export function localizePath(locale: Locale, path: string) {
  if (locale === DEFAULT_LOCALE || path.startsWith("#")) return path;
  if (path === "/") return `/${locale}`;
  if (path.startsWith("/#") || path.startsWith("/?")) return `/${locale}${path.slice(1)}`;
  return `/${locale}${path}`;
}

/** App path of a public pathname: "/lo/wallet" -> "/wallet", "/wallet" -> "/wallet" */
export function unlocalizePath(pathname: string) {
  const [, first, ...rest] = pathname.split("/");
  return isLocale(first) ? `/${rest.join("/")}` : pathname;
}

/** hreflang alternates for a page, Thai doubling as the default for other languages */
export function languageAlternates(path: string) {
  return {
    ...Object.fromEntries(LOCALES.map((locale) => [LOCALE_INFO[locale].tag, localizePath(locale, path)])),
    "x-default": localizePath(DEFAULT_LOCALE, path),
  };
}
