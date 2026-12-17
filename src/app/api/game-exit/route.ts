import { SITE } from "@/lib/site";
import { isLocale, localizePath } from "@/i18n/config";

/**
 * Where a game's own exit button leads (the callback address the game is opened with). Games play inside
 * the site's game window (components/home/game-lobby, GamePlayer): there this page asks the window to close
 * and the member is back on the page they left. A game opened in its own tab finds no window around it and
 * goes to the home page in the member's language instead.
 */
export function GET(request: Request) {
  const lang = new URL(request.url).searchParams.get("lang");
  const home = localizePath(isLocale(lang) ? lang : "th", "/");
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>${SITE.name}</title></head>
<body style="background:#100b20">
<script>(function(){var home=${JSON.stringify(home)};try{if(window.parent&&window.parent!==window){window.parent.postMessage({type:"genz:close-game"},location.origin);return;}}catch(e){}location.replace(home);})();</script>
<noscript><a href="${home}">${SITE.name}</a></noscript>
</body></html>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}
