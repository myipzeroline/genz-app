import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { categoryOf, searchKey, type Category } from "@/lib/kickoff-lobby";
import { q } from "@/server/db";

/**
 * The game lobby members see: Kickoff's providers as the back office arranged them (kickoff_providers,
 * kickoff_games, copied from Kickoff by the back office's scheduler). Readable by guests too: only
 * opening a game needs a member (actions.ts, launchGameAction).
 */

export interface LobbyProvider {
  id: number;
  name: string;
  category: Category;
  /** staff's picture (a media reference), or null */
  image: string | null;
  /** without staff's picture: the first of its games' pictures (the provider's own, outside this site) */
  cover: string | null;
  /** how many games it lists; 0 for providers that open their own lobby */
  games: number;
  hasGames: boolean;
  maintenance: boolean;
}

export interface LobbyGame {
  code: string;
  name: string;
  /** the provider's own picture address (outside this site) */
  image: string | null;
}

export interface FoundGame extends LobbyGame {
  lobbyId: number;
  provider: string;
}

type ProviderRaw = {
  lobby_id: number;
  name: string;
  type_code: number | null;
  category: string | null;
  image: string | null;
  has_games: number;
  game_count: number;
  maintenance: number;
  cover: string | null;
};

/**
 * The providers members see, in staff's order (then Kickoff's): not hidden, still listed by Kickoff,
 * in one of the tabs, and with something to open. Empty until the back office copied the catalog.
 */
export async function getLobby(): Promise<LobbyProvider[]> {
  "use cache";
  cacheTag("content");
  cacheLife("minutes");
  try {
    const rows = await q<ProviderRaw>(
      `SELECT p.lobby_id, p.name, p.type_code, p.category, p.image, p.has_games, p.game_count, p.maintenance,
         (SELECT g.image FROM kickoff_games g WHERE g.lobby_id = p.lobby_id AND g.image IS NOT NULL ORDER BY g.sort LIMIT 1) AS cover
       FROM kickoff_providers p
       WHERE p.hidden = 0 AND p.gone_at IS NULL AND (p.has_games = 0 OR p.game_count > 0)
       ORDER BY p.sort IS NULL, p.sort, p.kickoff_position IS NULL, p.kickoff_position, p.name`,
    );
    return rows.flatMap((r) => {
      const category = categoryOf({ lobbyId: Number(r.lobby_id), typeCode: r.type_code === null ? null : Number(r.type_code), category: r.category });
      if (!category) return [];
      return [
        {
          id: Number(r.lobby_id),
          name: r.name,
          category,
          image: r.image,
          cover: r.image ? null : r.cover,
          games: Number(r.game_count),
          hasGames: !!Number(r.has_games),
          maintenance: !!Number(r.maintenance),
        },
      ];
    });
  } catch (error) {
    // 1146: the back office has not created the tables yet.
    if ((error as { errno?: number }).errno !== 1146) console.error("[lobby]", error instanceof Error ? error.message : error);
    return [];
  }
}

/** One provider's games in Kickoff's order; [] for a provider members cannot see. */
export async function getProviderGames(lobbyId: number): Promise<LobbyGame[]> {
  "use cache";
  cacheTag("content");
  cacheLife("minutes");
  if (!(await getLobby()).some((p) => p.id === lobbyId && p.hasGames)) return [];
  const rows = await q<LobbyGame>("SELECT code, name, image FROM kickoff_games WHERE lobby_id = ? ORDER BY sort LIMIT 3000", lobbyId);
  return rows.map((r) => ({ code: r.code, name: r.name, image: r.image }));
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
  const providers = lobby.filter((p) => searchKey(p.name).includes(key));
  const listed = new Map(lobby.filter((p) => p.hasGames).map((p) => [p.id, p]));
  if (listed.size === 0) return { providers, games: [] };
  const rows = await q<{ lobby_id: number; code: string; name: string; image: string | null }>(
    "SELECT lobby_id, code, name, image FROM kickoff_games WHERE search LIKE ? AND lobby_id IN (?) ORDER BY search LIKE ? DESC, lobby_id, sort LIMIT 60",
    `%${key}%`,
    [...listed.keys()],
    `${key}%`,
  );
  return {
    providers,
    games: rows.map((r) => ({ lobbyId: Number(r.lobby_id), provider: listed.get(Number(r.lobby_id))!.name, code: r.code, name: r.name, image: r.image })),
  };
}
