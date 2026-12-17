/**
 * The browsers inside chat and social apps (LINE, Facebook, Messenger, Telegram…), where the site asks
 * to be opened in the phone's own browser instead (components/in-app-gate).
 */

const IN_APP = /\bLine\/|FBAN|FBAV|FB_IAB|FBIOS|Instagram|Messenger|TikTok|musical_ly|BytedanceWebview|Telegram/i;

/** Telegram's browser often says nothing in its user agent, but it puts its own object on the page. */
export const isInApp = (ua: string, page: object = typeof window === "undefined" ? {} : window) =>
  IN_APP.test(ua) || "TelegramWebviewProxy" in page || "TelegramWebviewProxyProto" in page;

/**
 * The address to hand to the phone's own browser. Cookies stay behind in the app, so a visitor who came
 * by an invite link goes through /r/CODE again, which remembers the code there.
 */
export function externalUrl(href: string): URL {
  const url = new URL(href);
  const ref = url.searchParams.get("ref")?.toUpperCase();
  const target = ref && /^[A-Z0-9]{4,12}$/.test(ref) ? new URL(`/r/${ref}`, url) : url;
  // LINE opens a link carrying this in the phone's own browser.
  if (/\bLine\//i.test(navigator.userAgent)) target.searchParams.set("openExternalBrowser", "1");
  return target;
}

/** Android: asks the phone to open the address in Chrome, else in its default browser. */
export const chromeIntent = (url: URL) =>
  `intent://${url.host}${url.pathname}${url.search}#Intent;scheme=${url.protocol.slice(0, -1)};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url.href)};end`;
