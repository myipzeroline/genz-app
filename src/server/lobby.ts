import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { categoryOf, searchKey, type Category } from "@/lib/game-products";
import { q } from "@/server/db";

/**
 * The game lobby members see: AMB SuperAPI's providers as the back office arranged them (game_products,
 * game_catalog: synced by the back office, switched on and off, filed under a tab, with a logo and an
 * icon). Readable by guests too: only opening a game needs a member (actions.ts, launchGameAction).
 */

/** The tabs this site shows: it offers no lottery, though the back office still files products under it. */
export type LobbyCategory = Exclude<Category, "lotto">;

export interface LobbyProvider {
  /** AMB's product id ("PGSOFT") */
  id: string;
  name: string;
  category: LobbyCategory;
  /** staff's picture (a media reference): the square icon, else the wide logo, or null */
  image: string | null;
  /** how the picture sits in the square tile: an icon fills it, a logo is shown whole */
  imageFit: "cover" | "contain";
  /** without staff's picture: the first of its games' pictures (the provider's own, outside this site) */
  cover: string | null;
  /** how many games it lists */
  games: number;
  /** always true: only providers with a game list are shown (AMB opens games by game code) */
  hasGames: boolean;
  /** always false: AMB lists no maintenance; staff switch a provider off instead */
  maintenance: boolean;
}

export interface LobbyGame {
  code: string;
  name: string;
  /** the provider's own picture address (outside this site) */
  image: string | null;
}

export interface FoundGame extends LobbyGame {
  productId: string;
  provider: string;
}

type ProviderRaw = {
  product_id: string;
  name: string;
  grp: string | null;
  category: string | null;
  icon: string | null;
  logo: string | null;
  games: number;
  cover: string | null;
};

/**
 * The providers members see, in staff's order: switched on, still offered by AMB, and with games to open.
 * The site offers no lottery: a provider filed under that tab is left out.
 * Empty until the back office synced the catalog.
 */
export async function getLobby(): Promise<LobbyProvider[]> {
  "use cache";
  cacheTag("content");
  cacheLife("minutes");
  try {
    const rows = await q<ProviderRaw>(
      `SELECT p.product_id, p.name, p.grp, p.category, p.icon, p.logo, p.games,
         (SELECT g.img FROM game_catalog g WHERE g.product_id = p.product_id AND g.img IS NOT NULL ORDER BY g.rank_no LIMIT 1) AS cover
       FROM game_products p
       WHERE p.enabled = 1 AND p.available = 1 AND p.games > 0
       ORDER BY p.sort, p.name`,
    );
    return rows.flatMap((r): LobbyProvider[] => {
      const category = categoryOf({ productId: r.product_id, grp: r.grp, category: r.category });
      if (category === "lotto") return [];
      const image = r.icon ?? r.logo;
      return [{
        id: r.product_id,
        name: r.name,
        category,
        image,
        imageFit: r.icon ? "cover" : "contain",
        cover: image ? null : r.cover,
        games: Number(r.games),
        hasGames: true,
        maintenance: false,
      }];
    });
  } catch (error) {
    // 1146: the back office has not created the tables yet.
    if ((error as { errno?: number }).errno !== 1146) console.error("[lobby]", error instanceof Error ? error.message : error);
    return [];
  }
}

/** One provider's games in AMB's order; [] for a provider members cannot see. */
export async function getProviderGames(productId: string): Promise<LobbyGame[]> {
  "use cache";
  cacheTag("content");
  cacheLife("minutes");
  if (!(await getLobby()).some((p) => p.id === productId)) return [];
  const rows = await q<{ code: string; name: string; img: string | null }>(
    "SELECT code, name, img FROM game_catalog WHERE product_id = ? ORDER BY rank_no, id LIMIT 3000",
    productId,
  );
  return rows.map((r) => ({ code: r.code, name: r.name, image: r.img }));
}

/** A provider's best-ranked games, for a row on the home page. */
export interface ProviderShelf {
  provider: LobbyProvider;
  games: LobbyGame[];
}

/** How many games a home-page row carries, and the least a provider needs to get a row of its own. */
const SHELF_GAMES = 12;
const SHELF_MIN = 6;

/**
 * The home page's rows of games, from the providers staff put first: "recommended" takes the two
 * best-ranked games (AMB's own order) of each of the first six providers with a real list, in turn; then
 * the first four of them get a row each. Nothing here claims popularity: it is staff's order and AMB's rank.
 */
export async function getHomeShelves(): Promise<{ picks: FoundGame[]; shelves: ProviderShelf[] }> {
  "use cache";
  cacheTag("content");
  cacheLife("minutes");
  const lobby = await getLobby();
  const chosen = lobby.filter((p) => p.games >= SHELF_MIN).slice(0, 6);
  if (chosen.length === 0) return { picks: [], shelves: [] };
  try {
    const rows = await q<{ product_id: string; code: string; name: string; img: string | null; rn: number }>(
      `SELECT product_id, code, name, img, rn FROM (
         SELECT product_id, code, name, img, ROW_NUMBER() OVER (PARTITION BY product_id ORDER BY rank_no, id) AS rn
         FROM game_catalog WHERE product_id IN (?) AND img IS NOT NULL
       ) ranked WHERE rn <= ? ORDER BY product_id, rn`,
      chosen.map((p) => p.id),
      SHELF_GAMES,
    );
    const byProvider = new Map<string, LobbyGame[]>();
    for (const r of rows) {
      const list = byProvider.get(r.product_id) ?? [];
      list.push({ code: r.code, name: r.name, image: r.img });
      byProvider.set(r.product_id, list);
    }
    const picks: FoundGame[] = [];
    for (let i = 0; i < 2; i++)
      for (const p of chosen) {
        const g = byProvider.get(p.id)?.[i];
        if (g) picks.push({ ...g, productId: p.id, provider: p.name });
      }
    const shelves = chosen
      .slice(0, 4)
      .map((provider) => ({ provider, games: byProvider.get(provider.id) ?? [] }))
      .filter((s) => s.games.length >= SHELF_MIN);
    return { picks, shelves };
  } catch (error) {
    console.error("[lobby] shelves:", error instanceof Error ? error.message : error);
    return { picks: [], shelves: [] };
  }
}

/** The shortest search members can run (letters and digits): one letter would match nearly everything. */
export const SEARCH_MIN = 2;

/**
 * Providers and games whose name (or game code) holds what was typed, letters and digits only, so
 * "sugar rush" finds Pragmatic's "vs20sugarrushx". Names starting with it come first; at most 60 games.
 */
export async function searchLobby(text: string): Promise<{ providers: LobbyProvider[]; games: FoundGame[] }> {
  "use cache";
  cacheTag("content");
  cacheLife("minutes");
  const key = searchKey(text).slice(0, 40);
  if (key.length < SEARCH_MIN) return { providers: [], games: [] };
  const lobby = await getLobby();
  const providers = lobby.filter((p) => searchKey(p.name).includes(key) || p.id.toLowerCase().includes(key));
  const listed = new Map(lobby.map((p) => [p.id, p]));
  if (listed.size === 0) return { providers, games: [] };
  const rows = await q<{ product_id: string; code: string; name: string; img: string | null }>(
    "SELECT product_id, code, name, img FROM game_catalog WHERE search LIKE ? AND product_id IN (?) ORDER BY search LIKE ? DESC, product_id, rank_no LIMIT 60",
    `%${key}%`,
    [...listed.keys()],
    `${key}%`,
  );
  return {
    providers,
    games: rows.map((r) => ({ productId: r.product_id, provider: listed.get(r.product_id)!.name, code: r.code, name: r.name, image: r.img })),
  };
}
