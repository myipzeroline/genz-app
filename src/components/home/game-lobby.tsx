"use client";

import { Cherry, ChevronRight, Dices, ExternalLink, Fish, Football, Loader2, Search, Spade, Wrench, X, type LucideIcon } from "lucide-react";
import Image from "next/image";
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { useI18n } from "@/i18n/client";
import { cx } from "@/lib/format";
import { watchFrameBlocked } from "@/lib/frame-block";
import { optimisable } from "@/lib/game-images";
import { CATEGORIES, searchKey } from "@/lib/game-products";
import { refreshMember, useAppState } from "@/lib/store";
import { useUI } from "@/lib/ui";
import { launchGameAction, lobbyGamesAction, searchGamesAction } from "@/server/actions";
import type { FoundGame, LobbyCategory, LobbyGame, LobbyProvider, ProviderShelf } from "@/server/lobby";
import { GameIcon, type GameIconName } from "../game-icon";
import { Picture } from "../picture";
import { PokerChip } from "../poker-chip-icon";
import { Sheet } from "../sheet";

/**
 * The game lobby: AMB SuperAPI's providers under round category buttons, three to a row, and rows of
 * games. A provider opens its games in a sheet. Search finds providers and games by name. Guests browse
 * everything; opening a game asks them to sign in. Games open in this tab, at the address AMB gives; the
 * game's exit button leads back here. Games play with the member's main balance itself (seamless wallet).
 */

/** Every tab but lottery, which the site does not offer (server/lobby.ts). */
const LOBBY_TABS = CATEGORIES.filter((c): c is LobbyCategory => c !== "lotto");

/**
 * Each tab's icon, and the hue its tiles are lit with (a provider or game without a picture shows it).
 * Casino is the roulette, cards the dealer showing her aces, poker the aces on a stack of chips.
 */
const TABS: Record<LobbyCategory, { label: string; icon: GameIconName; Glyph: LucideIcon; hue: number }> = {
  slot: { label: "สล็อต", icon: "slot-machine", Glyph: Cherry, hue: 85 },
  casino: { label: "คาสิโน", icon: "casino", Glyph: Dices, hue: 315 },
  sport: { label: "กีฬา", icon: "sport", Glyph: Football, hue: 150 },
  card: { label: "การ์ด", icon: "card", Glyph: Spade, hue: 330 },
  poker: { label: "โป๊กเกอร์", icon: "poker", Glyph: PokerChip, hue: 285 },
  fishing: { label: "ยิงปลา", icon: "fishing", Glyph: Fish, hue: 215 },
};

/** The line icon of a kind (lucide, one stroke weight everywhere), for its round button and its card. */
function KindGlyph({ kind, className }: { kind: LobbyCategory; className: string }) {
  const { Glyph } = TABS[kind];
  return <Glyph aria-hidden strokeWidth={1.75} className={className} />;
}

const tint = (category: LobbyCategory) => ({ "--h": TABS[category].hue }) as CSSProperties;

/** Matches the server's SEARCH_MIN: one letter would find nearly everything. */
const SEARCH_MIN = 2;
/** Games drawn at a time in a provider's sheet (Pragmatic alone lists 738). */
const PAGE = 60;

/** Pragmatic names its games by code ("vs20sugarrushx"): the readable part, "Sugarrushx". */
function prettyCode(code: string) {
  const s = code.replace(/^vs(ways)?\d*/i, "").replace(/[_-]+/g, " ").trim() || code;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** A tile is a third of a phone's width, or 9.5rem on a wider screen (the lobby's grid). */
const TILE_SIZES = "(max-width: 30rem) 31vw, 9.5rem";

/**
 * A provider's own picture, from its own servers. From a host the image optimiser knows (game-images.ts)
 * it comes as a small WebP the tile's size; from any other, as it is. Some refuse this site (Pragmatic
 * answers 435 from Thailand): a picture that fails is taken away, so the tile's own art shows, including
 * one that failed before the page came alive.
 */
function RemoteImage({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  const gone = (el: HTMLImageElement | null) => {
    if (el?.complete && el.naturalWidth === 0) setFailed(true);
  };
  return optimisable(src) ? (
    <Image src={src} alt="" fill sizes={TILE_SIZES} draggable={false} ref={gone} onError={() => setFailed(true)} className="object-cover" />
  ) : (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      loading="lazy"
      decoding="async"
      draggable={false}
      ref={gone}
      onError={() => setFailed(true)}
      className="absolute inset-0 size-full object-cover"
    />
  );
}

/** A provider without a picture of its own wears its name, set like a logo. */
function Wordmark({ name }: { name: string }) {
  const size = name.length <= 4 ? "text-[1.375rem]" : name.length <= 9 ? "text-[1.0625rem]" : name.length <= 14 ? "text-[0.9375rem]" : "text-[0.8125rem]";
  return (
    <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-2.5 text-center">
      <span className={cx("line-clamp-3 font-display font-bold tracking-[0.03em] break-words text-balance text-cream uppercase", size)} style={{ lineHeight: 1.05 }}>
        {name}
      </span>
      <span className="h-0.5 w-6 rounded-full bg-gold-400" />
    </span>
  );
}

/** A game being played in the site's game window: the address AMB gave and the game's name. */
type Playing = { url: string; name: string };

type Launcher = {
  busy: string | null;
  start: (productId: string, gameCode: string, name?: string) => void;
  playing: Playing | null;
  stop: () => void;
};

/**
 * Opens a game: guests are asked to sign in; members play it in the site's game window over the page, so
 * closing the game brings them back where they were, with no back button to press.
 */
function useLauncher(): Launcher {
  const { t, locale } = useI18n();
  const { member } = useAppState();
  const { openAuth } = useUI();
  const [busy, setBusy] = useState<string | null>(null);
  const [playing, setPlaying] = useState<Playing | null>(null);

  // Back from a game through the browser's back button: the page comes back as it was left, spinner and all.
  useEffect(() => {
    const restored = (e: PageTransitionEvent) => {
      if (e.persisted) setBusy(null);
    };
    window.addEventListener("pageshow", restored);
    return () => window.removeEventListener("pageshow", restored);
  }, []);

  const start = (productId: string, gameCode: string, name = "") => {
    if (busy || playing) return;
    if (!member) {
      toast(t("เข้าสู่ระบบก่อน แล้วเข้าเล่นได้เลย"));
      openAuth("login");
      return;
    }
    setBusy(`${productId}:${gameCode}`);
    launchGameAction({ productId, gameCode, lang: locale }).then(
      (r) => {
        setBusy(null);
        if (r.ok) return void setPlaying({ url: r.data.url, name });
        if (r.login) openAuth("login");
        else toast.error(t(r.message, r.vars));
      },
      () => {
        setBusy(null);
        toast.error(t("เชื่อมต่อไม่สำเร็จ ลองใหม่อีกครั้ง"));
      },
    );
  };
  const stop = () => {
    setPlaying(null);
    // The game played with the member's own balance (seamless wallet): show what is left now.
    void refreshMember();
  };
  return { busy, start, playing, stop };
}

/**
 * The game window: the game full screen over the page, under a slim bar with its name, "open in a new tab"
 * (for a provider that will not play inside another site) and the close button. The phone's back button,
 * Escape and the game's own exit button (app/api/game-exit) all close it; the page underneath never left.
 * Where the site's security policy refuses the frame (lib/frame-block), the game takes the whole page.
 */
function GamePlayer({ playing, onClose }: { playing: Playing; onClose: () => void }) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  const done = useRef(false);
  const [loaded, setLoaded] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const dialog = ref.current;
    const root = document.documentElement;
    if (dialog && !dialog.open) dialog.showModal();
    root.dataset.popup = "open";
    // A history entry of its own, so the phone's back button closes the game instead of leaving the site.
    window.history.pushState({ genzGame: true }, "");
    const finish = () => {
      if (done.current) return;
      done.current = true;
      closeRef.current();
    };
    const onPop = () => finish();
    const onMessage = (event: MessageEvent) => {
      if (event.origin === window.location.origin && (event.data as { type?: string } | null)?.type === "genz:close-game") requestClose();
    };
    window.addEventListener("popstate", onPop);
    window.addEventListener("message", onMessage);
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("message", onMessage);
      delete root.dataset.popup;
      dialog?.close();
    };
  }, []);

  // A layout effect: listening has to start before the browser reports the refused frame.
  useLayoutEffect(
    () =>
      watchFrameBlocked(playing.url, () => {
        setBlocked(true);
        // Coming back with the back button can restore this page as it was left: close the window then.
        window.addEventListener("pageshow", (event) => {
          if (!event.persisted || done.current) return;
          done.current = true;
          closeRef.current();
        });
        // Replaces the window's own history entry, so one press of back returns to the lobby.
        window.location.replace(playing.url);
      }),
    [playing.url],
  );

  // Leave through the history entry the window added, so it does not linger behind the page.
  function requestClose() {
    if ((window.history.state as { genzGame?: boolean } | null)?.genzGame) window.history.back();
    else if (!done.current) {
      done.current = true;
      closeRef.current();
    }
  }

  return (
    <dialog
      ref={ref}
      className="game-player"
      aria-label={playing.name || t("เกม")}
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
    >
      <div className="game-player-bar">
        <p className="min-w-0 flex-1 truncate font-display text-[0.9375rem] text-cream">{playing.name}</p>
        <a
          href={playing.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => requestClose()}
          className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold text-mist hover:text-cream"
        >
          <ExternalLink className="size-4" aria-hidden />
          {t("เปิดในแท็บใหม่")}
        </a>
        <button type="button" onClick={requestClose} aria-label={t("ปิดเกม")} className="grid size-11 shrink-0 place-items-center rounded-full bg-velvet-800 text-cream hover:bg-velvet-700">
          <X className="size-5" aria-hidden />
        </button>
      </div>
      <div className="game-player-stage">
        {/* While the game loads: the frame stays hidden (globals.css) and this shows in its place */}
        {loaded && !blocked ? null : (
          <div className="game-player-wait" aria-hidden>
            <Loader2 className="size-8 animate-spin text-gold-300" />
            <p className="text-sm text-mist">{t("กำลังเข้าเล่น")}</p>
          </div>
        )}
        <iframe
          src={playing.url}
          title={playing.name || t("เกม")}
          allow="fullscreen; autoplay; encrypted-media; clipboard-write; web-share"
          allowFullScreen
          onLoad={() => setLoaded(true)}
          data-loaded={loaded && !blocked}
          className="game-player-frame"
        />
      </div>
    </dialog>
  );
}

/** Providers shown at first under a category; the rest open with "see all". */
const FIRST_PROVIDERS = 9;

/**
 * The games on the home page, laid out like a game portal: the kinds of game as a row of round buttons,
 * the chosen kind's card and its providers, then rows of games (recommended, and the first providers'
 * own best-ranked games) that scroll sideways. Every provider and every "see all" opens the same sheet of
 * that provider's games.
 */
export function GameLobby({ providers, picks, shelves }: { providers: LobbyProvider[]; picks: FoundGame[]; shelves: ProviderShelf[] }) {
  const titleId = useId();
  const tabsId = useId();
  const { t } = useI18n();
  const launcher = useLauncher();
  // Only the kinds with a provider in them (AMB has no fishing provider of its own, for one), in the usual order.
  const filled = LOBBY_TABS.filter((c) => providers.some((p) => p.category === c));
  const tabs: readonly LobbyCategory[] = filled.length > 0 ? filled : LOBBY_TABS;
  const [tab, setTab] = useState<LobbyCategory>(() => tabs[0] ?? "slot");
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [sheet, setSheet] = useState<{ provider: LobbyProvider; open: boolean } | null>(null);
  const [games, setGames] = useState<Record<string, LobbyGame[] | "failed">>({});
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const searching = searchKey(query).length >= SEARCH_MIN;
  const list = providers.filter((p) => p.category === tab);
  const shown = showAll ? list : list.slice(0, FIRST_PROVIDERS);
  const tabGames = list.reduce((sum, p) => sum + p.games, 0);
  const byId = new Map(providers.map((p) => [p.id, p]));

  const loadGames = (p: LobbyProvider) => {
    if (games[p.id] && games[p.id] !== "failed") return;
    lobbyGamesAction(p.id).then(
      (r) => setGames((all) => ({ ...all, [p.id]: r.ok ? r.data.games : "failed" })),
      () => setGames((all) => ({ ...all, [p.id]: "failed" })),
    );
  };

  const choose = (p: LobbyProvider) => {
    if (p.maintenance) return;
    setSheet({ provider: p, open: true });
    loadGames(p);
  };

  const pick = (c: LobbyCategory) => {
    setTab(c);
    setShowAll(false);
  };

  // Left and right (or Home and End) move between the kinds, as in any tab list.
  const onTabKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const at = tabs.indexOf(tab);
    const next = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    const i = (next + tabs.length) % tabs.length;
    pick(tabs[i]);
    tabRefs.current[i]?.focus();
  };

  return (
    <>
      <section id="games" aria-labelledby={titleId} className="scroll-mt-20 pt-5">
        <h2 id={titleId} className="sr-only">
          {t("รวมทุกค่าย")}
        </h2>

        {providers.length === 0 ? (
          <p className="panel mx-4 px-5 py-9 text-center leading-relaxed text-pretty text-mist">{t("กำลังเตรียมห้องเล่น อีกสักครู่กลับมาใหม่นะ")}</p>
        ) : (
          <>
            {/* The kinds of game, a row of round buttons filling the width */}
            <div role="tablist" aria-label={t("หมวดหมู่")} onKeyDown={onTabKey} className="cat-rail no-scrollbar">
              {tabs.map((c, i) => (
                <button
                  key={c}
                  ref={(el) => {
                    tabRefs.current[i] = el;
                  }}
                  type="button"
                  role="tab"
                  id={`${tabsId}-${c}`}
                  aria-selected={c === tab}
                  aria-controls={`${tabsId}-panel`}
                  tabIndex={c === tab ? 0 : -1}
                  onClick={() => pick(c)}
                  className="cat-chip"
                >
                  <span className="cat-disc">
                    <KindGlyph kind={c} className="size-7" />
                  </span>
                  {t(TABS[c].label)}
                </button>
              ))}
            </div>

            <div role="tabpanel" id={`${tabsId}-panel`} aria-labelledby={`${tabsId}-${tab}`} className="px-4">
              {/* The chosen kind's card, lit in its own hue, with its piece on the right; it slides in on a change */}
              <div key={tab} style={tint(tab)} className="kind-card mt-3 flex min-h-[6.5rem] items-center justify-between gap-3 overflow-hidden py-4 pr-3 pl-5">
                <div className="min-w-0">
                  <p className="font-display text-[1.75rem] leading-tight text-cream [&:lang(km)]:leading-[1.45] [&:lang(lo)]:leading-[1.45]">{t(TABS[tab].label)}</p>
                  <p className="mt-1 text-sm text-mist tabular-nums">{t("{providers} ค่าย · {games} เกม", { providers: list.length, games: tabGames.toLocaleString("en-US") })}</p>
                </div>
                <span className="kind-seal" aria-hidden>
                  <KindGlyph kind={tab} className="size-11" />
                </span>
              </div>

              <div className="mt-4">
                <SearchField value={query} onChange={setQuery} />
              </div>

              {searching ? (
                <SearchResults query={query} launcher={launcher} onChoose={choose} categoryOf={new Map(providers.map((p) => [p.id, p.category]))} />
              ) : list.length === 0 ? (
                <p className="panel mt-4 px-3 py-10 text-center text-sm text-mist">{t("หมวดนี้ยังไม่มีค่าย")}</p>
              ) : (
                <>
                  <ul className="mt-4 grid grid-cols-3 gap-x-2.5 gap-y-4">
                    {shown.map((p) => (
                      <li key={p.id}>
                        <ProviderCard provider={p} busy={launcher.busy === `${p.id}:`} onOpen={() => choose(p)} />
                      </li>
                    ))}
                  </ul>
                  {list.length > FIRST_PROVIDERS ? (
                    <button type="button" onClick={() => setShowAll((v) => !v)} aria-expanded={showAll} className="btn btn-outline mt-5 w-full">
                      {showAll ? t("ย่อรายการ") : t("ดูทั้งหมด {n} ค่าย", { n: list.length })}
                    </button>
                  ) : null}
                </>
              )}
            </div>
          </>
        )}
      </section>

      {/* Rows of games that scroll sideways: a mix from the first providers, then each of them on its own */}
      {picks.length > 0 ? <GameRow title={t("เกมแนะนำ")} icon="fire" games={picks} launcher={launcher} categoryOf={(id) => byId.get(id)?.category ?? "slot"} /> : null}
      {shelves.map((shelf) => (
        <GameRow
          key={shelf.provider.id}
          title={shelf.provider.name}
          provider={shelf.provider}
          games={shelf.games.map((g) => ({ ...g, productId: shelf.provider.id, provider: shelf.provider.name }))}
          launcher={launcher}
          categoryOf={() => shelf.provider.category}
          onSeeAll={() => choose(shelf.provider)}
        />
      ))}

      {launcher.playing ? <GamePlayer key={launcher.playing.url} playing={launcher.playing} onClose={launcher.stop} /> : null}

      <Sheet open={!!sheet?.open} onClose={() => setSheet((s) => (s ? { ...s, open: false } : s))} title={sheet?.provider.name ?? ""} titleId={`${titleId}-sheet`} full>
        {sheet ? (
          <ProviderGames
            key={sheet.provider.id}
            provider={sheet.provider}
            games={games[sheet.provider.id]}
            launcher={launcher}
            onRetry={() => {
              setGames((all) => {
                const rest = { ...all };
                delete rest[sheet.provider.id];
                return rest;
              });
              lobbyGamesAction(sheet.provider.id).then(
                (r) => setGames((all) => ({ ...all, [sheet.provider.id]: r.ok ? r.data.games : "failed" })),
                () => setGames((all) => ({ ...all, [sheet.provider.id]: "failed" })),
              );
            }}
          />
        ) : null}
      </Sheet>
    </>
  );
}

/** A row of games under a title, scrolling sideways; a provider's row offers all its games in the sheet. */
function GameRow({
  title,
  icon,
  provider,
  games,
  launcher,
  categoryOf,
  onSeeAll,
}: {
  title: string;
  icon?: GameIconName;
  provider?: LobbyProvider;
  games: FoundGame[];
  launcher: Launcher;
  categoryOf: (productId: string) => LobbyCategory;
  onSeeAll?: () => void;
}) {
  const { t } = useI18n();
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="pt-8">
      <div className="flex items-center justify-between gap-3 px-4">
        <h2 id={titleId} className="flex min-w-0 items-center gap-2 font-display text-[1.3125rem] leading-tight text-cream">
          {provider?.image ? (
            <span className="relative size-8 shrink-0 overflow-hidden rounded-lg shadow-[inset_0_0_0_1px_oklch(1_0_0/0.12)]">
              <Picture src={provider.image} cdnWidth={96} alt="" fill sizes="2rem" className={provider.imageFit === "contain" ? "object-contain p-0.5" : "object-cover"} />
            </span>
          ) : icon ? (
            <GameIcon name={icon} size={28} className="size-7 shrink-0" />
          ) : null}
          <span className="truncate">{title}</span>
        </h2>
        {onSeeAll ? (
          <button type="button" onClick={onSeeAll} aria-haspopup="dialog" className="flex min-h-11 shrink-0 items-center gap-0.5 text-sm font-semibold text-gold-300 hover:text-gold-200">
            {t("ดูทั้งหมด")}
            <ChevronRight className="size-4" aria-hidden />
          </button>
        ) : null}
      </div>
      <ul className="no-scrollbar mt-3 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 pb-1">
        {games.map((g) => (
          <li key={`${g.productId}:${g.code}`} className="w-[6.75rem] shrink-0 snap-start">
            <GameTile game={g} productId={g.productId} provider={provider ? undefined : g.provider} category={categoryOf(g.productId)} launcher={launcher} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function SearchField({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  const { t } = useI18n();
  return (
    <label className="relative block">
      <span className="sr-only">{placeholder ?? t("ค้นหาเกมหรือค่าย")}</span>
      <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-gold-400" aria-hidden />
      <input
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        spellCheck={false}
        maxLength={60}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder ?? t("ค้นหาเกมหรือค่าย")}
        className="lobby-search field-input field-game pr-12 pl-12"
      />
      {value ? (
        <button type="button" onClick={() => onChange("")} aria-label={t("ล้างคำค้นหา")} className="absolute top-1/2 right-1 grid size-11 -translate-y-1/2 place-items-center rounded-full text-mist hover:text-cream">
          <X className="size-5" aria-hidden />
        </button>
      ) : null}
    </label>
  );
}

/** A tile covered while something happens to it: closed for maintenance, or on its way to the game. */
function TileNotice({ children, tone }: { children: ReactNode; tone: "gold" | "cream" }) {
  return (
    <span className={cx("absolute inset-0 z-[2] flex flex-col items-center justify-center gap-1 bg-velvet-950/75 px-1 text-center text-xs leading-tight font-semibold", tone === "gold" ? "text-gold-300" : "text-cream")}>
      {children}
    </span>
  );
}

function ProviderCard({ provider: p, busy, onOpen }: { provider: LobbyProvider; busy: boolean; onOpen: () => void }) {
  const { t } = useI18n();
  return (
    <button type="button" onClick={onOpen} disabled={p.maintenance} aria-busy={busy || undefined} className="provider-card">
      <span className={cx("game-art aspect-square", p.maintenance && "grayscale")} style={tint(p.category)}>
        {/* The tile's own art: what shows until (or unless) a picture covers it */}
        <Wordmark name={p.name} />
        {p.image ? (
          // An icon fills the tile; a wide logo is shown whole on the tile's own art.
          <Picture src={p.image} cdnWidth={320} alt="" fill sizes={TILE_SIZES} className={p.imageFit === "contain" ? "object-contain p-2" : "object-cover"} />
        ) : p.cover ? (
          <RemoteImage src={p.cover} />
        ) : null}
        {p.maintenance ? (
          <TileNotice tone="gold">
            <Wrench className="size-4" aria-hidden />
            {t("ปิดปรับปรุง")}
          </TileNotice>
        ) : busy ? (
          <TileNotice tone="cream">
            <Loader2 className="size-5 animate-spin" aria-hidden />
            {t("กำลังเข้าเล่น")}
          </TileNotice>
        ) : null}
      </span>
      <span className="mt-2 block truncate text-[0.8125rem] leading-tight font-semibold text-cream">{p.name}</span>
      <span className="mt-1 block truncate text-xs leading-tight text-dust tabular-nums">
        {p.hasGames ? t("{n} เกม", { n: p.games.toLocaleString("en-US") }) : t("เข้าเล่นได้ทันที")}
      </span>
    </button>
  );
}

function GameTile({ game, productId, provider, category, launcher }: { game: LobbyGame; productId: string; provider?: string; category: LobbyCategory; launcher: Launcher }) {
  const { t } = useI18n();
  const busy = launcher.busy === `${productId}:${game.code}`;
  const name = game.name !== game.code ? game.name : prettyCode(game.code);
  return (
    <button type="button" onClick={() => launcher.start(productId, game.code, name)} aria-busy={busy || undefined} className="game-tile group">
      <span className="game-art aspect-square" style={tint(category)}>
        <span className="absolute inset-0 grid place-items-center">
          <GameIcon name={TABS[category].icon} size={40} className="size-10 opacity-90" />
        </span>
        {game.image ? <RemoteImage src={game.image} /> : null}
        {busy ? (
          <TileNotice tone="cream">
            <Loader2 className="size-6 animate-spin text-gold-300" aria-label={t("กำลังเข้าเล่น")} />
          </TileNotice>
        ) : null}
      </span>
      <span className="mt-1.5 line-clamp-2 text-xs leading-snug text-mist group-hover:text-cream">{name}</span>
      {provider ? <span className="mt-0.5 block truncate text-xs leading-tight text-dust">{provider}</span> : null}
    </button>
  );
}

/** A provider's games in its sheet, with a filter of their own. */
function ProviderGames({ provider, games, launcher, onRetry }: { provider: LobbyProvider; games: LobbyGame[] | "failed" | undefined; launcher: Launcher; onRetry: () => void }) {
  const { t } = useI18n();
  const [filter, setFilter] = useState("");
  const [shown, setShown] = useState(PAGE);
  if (games === "failed") {
    return (
      <div className="py-10 text-center">
        <p className="text-mist">{t("โหลดรายชื่อเกมไม่สำเร็จ")}</p>
        <button type="button" onClick={onRetry} className="btn btn-outline mt-4">
          {t("ลองใหม่")}
        </button>
      </div>
    );
  }
  if (!games) {
    return (
      <div className="grid grid-cols-3 gap-x-2.5 gap-y-4" aria-busy="true" aria-label={t("กำลังโหลดเกม")}>
        {Array.from({ length: 9 }, (_, i) => (
          <span key={i} className="aspect-square animate-pulse rounded-md bg-velvet-800" />
        ))}
      </div>
    );
  }
  const key = searchKey(filter);
  const matching = key ? games.filter((g) => searchKey(`${g.name} ${g.code}`).includes(key)) : games;
  return (
    <div>
      <SearchField value={filter} onChange={(v) => (setFilter(v), setShown(PAGE))} placeholder={t("ค้นหาเกมในค่ายนี้")} />
      <p className="mt-3 mb-3 text-xs text-dust tabular-nums" aria-live="polite">
        {key ? t("พบ {n} เกม", { n: matching.length.toLocaleString("en-US") }) : t("{n} เกม", { n: games.length.toLocaleString("en-US") })}
      </p>
      {matching.length === 0 ? (
        <p className="py-8 text-center text-mist">{t("ไม่พบเกมที่ค้นหา")}</p>
      ) : (
        <ul className="grid grid-cols-3 gap-x-2.5 gap-y-4">
          {matching.slice(0, shown).map((g) => (
            <li key={g.code}>
              <GameTile game={g} productId={provider.id} category={provider.category} launcher={launcher} />
            </li>
          ))}
        </ul>
      )}
      {matching.length > shown ? (
        <button type="button" onClick={() => setShown((n) => n + PAGE)} className="btn btn-outline mt-5 w-full">
          {t("ดูเพิ่มอีก {n} เกม", { n: Math.min(PAGE, matching.length - shown) })}
        </button>
      ) : null}
    </div>
  );
}

type Found = { key: string; providers: LobbyProvider[]; games: FoundGame[]; error: string | null };

/** What the lobby's search found, asked a moment after typing stops. */
function SearchResults({ query, launcher, onChoose, categoryOf }: { query: string; launcher: Launcher; onChoose: (p: LobbyProvider) => void; categoryOf: ReadonlyMap<string, LobbyCategory> }) {
  const { t } = useI18n();
  const key = searchKey(query);
  const [found, setFound] = useState<Found | null>(null);

  useEffect(() => {
    let stale = false;
    const timer = window.setTimeout(() => {
      searchGamesAction(key).then(
        (r) => {
          if (!stale) setFound(r.ok ? { key, ...r.data, error: null } : { key, providers: [], games: [], error: t(r.message, r.vars) });
        },
        () => {
          if (!stale) setFound({ key, providers: [], games: [], error: t("เชื่อมต่อไม่สำเร็จ ลองใหม่อีกครั้ง") });
        },
      );
    }, 250);
    return () => {
      stale = true;
      window.clearTimeout(timer);
    };
  }, [key, t]);

  const ready = found?.key === key ? found : null;
  return (
    <div className="mt-5" aria-live="polite">
      {!ready ? (
        <p className="flex items-center justify-center gap-2 py-10 text-mist">
          <Loader2 className="size-5 animate-spin" aria-hidden />
          {t("กำลังค้นหา")}
        </p>
      ) : ready.error ? (
        <p className="py-10 text-center text-coral">{ready.error}</p>
      ) : ready.providers.length === 0 && ready.games.length === 0 ? (
        <p className="py-10 text-center text-pretty text-mist">{t("ไม่พบเกมหรือค่ายที่ตรงกับ “{q}”", { q: query.trim() })}</p>
      ) : (
        <>
          {ready.providers.length > 0 ? (
            <>
              <p className="mb-3 font-display text-lg leading-tight text-cream">{t("ค่าย")}</p>
              <ul className="mb-7 grid grid-cols-3 gap-x-2.5 gap-y-4">
                {ready.providers.map((p) => (
                  <li key={p.id}>
                    <ProviderCard provider={p} busy={launcher.busy === `${p.id}:`} onOpen={() => onChoose(p)} />
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          {ready.games.length > 0 ? (
            <>
              <p className="mb-3 font-display text-lg leading-tight text-cream">{t("เกม")}</p>
              <ul className="grid grid-cols-3 gap-x-2.5 gap-y-4">
                {ready.games.map((g) => (
                  <li key={`${g.productId}:${g.code}`}>
                    <GameTile game={g} productId={g.productId} provider={g.provider} category={categoryOf.get(g.productId) ?? "slot"} launcher={launcher} />
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </>
      )}
    </div>
  );
}
