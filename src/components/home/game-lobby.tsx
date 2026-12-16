"use client";

import { Loader2, Search, Wrench, X } from "lucide-react";
import Image from "next/image";
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { toast } from "sonner";
import objGames from "@/assets/art/obj-games.webp";
import { useI18n } from "@/i18n/client";
import { cx } from "@/lib/format";
import { optimisable } from "@/lib/game-images";
import { CATEGORIES, searchKey, type Category } from "@/lib/game-products";
import { useAppState } from "@/lib/store";
import { useUI } from "@/lib/ui";
import { launchGameAction, lobbyGamesAction, searchGamesAction } from "@/server/actions";
import type { FoundGame, LobbyGame, LobbyProvider } from "@/server/lobby";
import { GameIcon, type GameIconName } from "../game-icon";
import { Picture } from "../picture";
import { SectionHeading } from "../section-heading";
import { Sheet } from "../sheet";

/**
 * The game lobby: AMB SuperAPI's providers under seven category tabs across the top, three to a row. A
 * provider opens its games in a sheet. Search finds providers and games by name. Guests browse everything;
 * opening a game asks them to sign in. Games open in this tab, at the address AMB gives; the game's exit
 * button leads back here. Games play with the member's main balance itself (seamless wallet).
 */

/**
 * Each tab's icon, and the hue its tiles are lit with (a provider or game without a picture shows it).
 * Casino is the roulette, cards the dealer showing her aces, poker the aces on a stack of chips, lotto the
 * 7-8-9 balls on a ticket.
 */
const TABS: Record<Category, { label: string; icon: GameIconName; hue: number }> = {
  slot: { label: "สล็อต", icon: "slot-machine", hue: 85 },
  casino: { label: "คาสิโน", icon: "casino", hue: 25 },
  sport: { label: "กีฬา", icon: "sport", hue: 150 },
  lotto: { label: "หวย", icon: "lotto", hue: 65 },
  card: { label: "การ์ด", icon: "card", hue: 330 },
  poker: { label: "โป๊กเกอร์", icon: "poker", hue: 285 },
  fishing: { label: "ยิงปลา", icon: "fishing", hue: 215 },
};

const tint = (category: Category) => ({ "--h": TABS[category].hue }) as CSSProperties;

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

type Launcher = { busy: string | null; start: (productId: string, gameCode: string) => void };

/** Opens a game: guests are asked to sign in; members go to the address AMB gives, in this tab. */
function useLauncher(): Launcher {
  const { t, locale } = useI18n();
  const { member } = useAppState();
  const { openAuth } = useUI();
  const [busy, setBusy] = useState<string | null>(null);

  // Back from a game through the browser's back button: the page comes back as it was left, spinner and all.
  useEffect(() => {
    const restored = (e: PageTransitionEvent) => {
      if (e.persisted) setBusy(null);
    };
    window.addEventListener("pageshow", restored);
    return () => window.removeEventListener("pageshow", restored);
  }, []);

  const start = (productId: string, gameCode: string) => {
    if (busy) return;
    if (!member) {
      toast(t("เข้าสู่ระบบก่อน แล้วเข้าเล่นได้เลย"));
      openAuth("login");
      return;
    }
    setBusy(`${productId}:${gameCode}`);
    launchGameAction({ productId, gameCode, lang: locale }).then(
      (r) => {
        // On the way to the game the spinner stays until the browser leaves.
        if (r.ok) return void window.location.assign(r.data.url);
        setBusy(null);
        if (r.login) openAuth("login");
        else toast.error(t(r.message, r.vars));
      },
      () => {
        setBusy(null);
        toast.error(t("เชื่อมต่อไม่สำเร็จ ลองใหม่อีกครั้ง"));
      },
    );
  };
  return { busy, start };
}

export function GameLobby({ providers }: { providers: LobbyProvider[] }) {
  const titleId = useId();
  const tabsId = useId();
  const { t } = useI18n();
  const launcher = useLauncher();
  // Only the tabs with a provider in them (AMB has no fishing provider of its own, for one), in the usual order.
  const filled = CATEGORIES.filter((c) => providers.some((p) => p.category === c));
  const tabs: readonly Category[] = filled.length > 0 ? filled : CATEGORIES;
  const [tab, setTab] = useState<Category>(() => tabs[0] ?? "slot");
  const [query, setQuery] = useState("");
  const [sheet, setSheet] = useState<{ provider: LobbyProvider; open: boolean } | null>(null);
  const [games, setGames] = useState<Record<string, LobbyGame[] | "failed">>({});
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const searching = searchKey(query).length >= SEARCH_MIN;
  const list = providers.filter((p) => p.category === tab);
  const totalGames = providers.reduce((sum, p) => sum + p.games, 0);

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

  // Left and right (or Home and End) move between the tabs, as in any tab list.
  const onTabKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const at = tabs.indexOf(tab);
    const next = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    const i = (next + tabs.length) % tabs.length;
    setTab(tabs[i]);
    tabRefs.current[i]?.focus();
  };

  return (
    <section id="games" aria-labelledby={titleId} className="scroll-mt-32 px-4 pt-7">
      <SectionHeading
        id={titleId}
        art={objGames}
        aside={providers.length > 0 ? <span className="text-sm text-mist">{t("{providers} ค่าย · {games} เกม", { providers: providers.length, games: totalGames.toLocaleString("en-US") })}</span> : undefined}
      >
        {t("รวมทุกค่าย")}
      </SectionHeading>

      {providers.length === 0 ? (
        <p className="mt-5 rounded-2xl border border-velvet-700 px-4 py-10 text-center leading-relaxed text-pretty text-mist">{t("กำลังเตรียมห้องเล่น อีกสักครู่กลับมาใหม่นะ")}</p>
      ) : (
        <>
          <div className="mt-5">
            <SearchField value={query} onChange={setQuery} />
          </div>
          {searching ? (
            <SearchResults query={query} launcher={launcher} onChoose={choose} categoryOf={new Map(providers.map((p) => [p.id, p.category]))} />
          ) : (
            <>
              <div role="tablist" aria-label={t("หมวดหมู่")} onKeyDown={onTabKey} className="lobby-tabs mt-3">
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
                    onClick={() => setTab(c)}
                    className="lobby-tab"
                  >
                    <GameIcon name={TABS[c].icon} size={32} className="lobby-tab-icon size-8" />
                    <span className="lobby-tab-label">{t(TABS[c].label)}</span>
                  </button>
                ))}
              </div>

              <div role="tabpanel" id={`${tabsId}-panel`} aria-labelledby={`${tabsId}-${tab}`} className="mt-5">
                <p className="mb-3 flex items-baseline justify-between gap-2">
                  <span className="font-display text-lg leading-tight text-cream">{t(TABS[tab].label)}</span>
                  <span className="text-xs text-dust tabular-nums">{t("{n} ค่าย", { n: list.length })}</span>
                </p>
                {list.length === 0 ? (
                  <p className="rounded-2xl border border-velvet-700 px-3 py-10 text-center text-sm text-mist">{t("หมวดนี้ยังไม่มีค่าย")}</p>
                ) : (
                  <ul className="grid grid-cols-3 gap-x-2.5 gap-y-4">
                    {list.map((p) => (
                      <li key={p.id}>
                        <ProviderCard provider={p} busy={launcher.busy === `${p.id}:`} onOpen={() => choose(p)} />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </>
      )}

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
      <span className="mt-1 block truncate text-[0.6875rem] leading-tight text-dust tabular-nums">
        {p.hasGames ? t("{n} เกม", { n: p.games.toLocaleString("en-US") }) : t("เข้าเล่นได้ทันที")}
      </span>
    </button>
  );
}

function GameTile({ game, productId, provider, category, launcher }: { game: LobbyGame; productId: string; provider?: string; category: Category; launcher: Launcher }) {
  const { t } = useI18n();
  const busy = launcher.busy === `${productId}:${game.code}`;
  const name = game.name !== game.code ? game.name : prettyCode(game.code);
  return (
    <button type="button" onClick={() => launcher.start(productId, game.code)} aria-busy={busy || undefined} className="game-tile group">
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
      {provider ? <span className="mt-0.5 block truncate text-[0.6875rem] leading-tight text-dust">{provider}</span> : null}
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
          <span key={i} className="aspect-square animate-pulse rounded-2xl bg-velvet-800" />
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
function SearchResults({ query, launcher, onChoose, categoryOf }: { query: string; launcher: Launcher; onChoose: (p: LobbyProvider) => void; categoryOf: ReadonlyMap<string, Category> }) {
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
