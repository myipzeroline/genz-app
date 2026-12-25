import { NextResponse, type NextRequest } from "next/server";
import { DEFAULT_LOCALE, LOCALE_COOKIE, isLocale, type Locale } from "@/i18n/config";

/**
 * A saved choice wins. Otherwise Lao, Khmer, Burmese and Chinese browsers start in their language and
 * everyone else starts in Thai: many Thai players keep their phones in English, so English is never guessed.
 */
const GUESSED = new Set<string>(["lo", "km", "my", "zh"]);

function preferredLocale(request: NextRequest): Locale {
  const saved = request.cookies.get(LOCALE_COOKIE)?.value;
  if (isLocale(saved)) return saved;
  const first = request.headers.get("accept-language")?.split(",")[0]?.trim().slice(0, 2).toLowerCase();
  return first && GUESSED.has(first) && isLocale(first) ? first : DEFAULT_LOCALE;
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const segment = pathname.split("/")[1];

  // /th/... is only the internal address of the Thai pages; visitors get the clean URL.
  if (segment === DEFAULT_LOCALE) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.slice(DEFAULT_LOCALE.length + 1) || "/";
    return NextResponse.redirect(url, 308);
  }

  if (isLocale(segment)) return NextResponse.next();

  const locale = preferredLocale(request);
  const url = request.nextUrl.clone();
  url.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;
  return locale === DEFAULT_LOCALE ? NextResponse.rewrite(url) : NextResponse.redirect(url);
}

export const config = {
  // Pages only: skip Next internals, API routes, referral links (/r/CODE), campaign links (/c/CODE) and files
  // such as /brand/icon.png
  matcher: ["/((?!_next|api|r/|c/|.*\\..*).*)"],
};
