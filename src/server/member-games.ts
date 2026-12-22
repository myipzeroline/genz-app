import "server-only";
import { q, q1, run, tolerateMissingTable } from "@/server/db";
import { getLobby, type FoundGame } from "@/server/lobby";

/*
 * The games a member opened last and the ones they marked as favourites (member_games, from the back office's
 * migration 34), for the home page's rows "played last" and "favourites": each game one tap from play, on
 * every device the member signs in on. Before the table exists there is nothing to show, and the rows simply
 * stay away; nothing else waits on it.
 */

/** How many games "played last" shows, and how many favourites a member may keep. */
export const RECENT_SHOWN = 12;
export const FAVORITES_MAX = 60;

/** A game was opened: it goes to the front of the member's "played last". */
export async function recordPlay(userId: number, productId: string, gameCode: string, now = Date.now()): Promise<void> {
  await tolerateMissingTable(
    () =>
      run(
        "INSERT INTO member_games (user_id, product_id, game_code, played_at) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE played_at = VALUES(played_at)",
        userId,
        productId,
        gameCode,
        now,
      ),
    undefined,
  );
}

export type FavoriteResult = { ok: true; on: boolean } | { ok: false; error: "full" | "unavailable" };

/** Mark a game as a favourite (it keeps the moment it was first marked) or take the mark off. */
export async function setFavorite(userId: number, productId: string, gameCode: string, on: boolean, now = Date.now()): Promise<FavoriteResult> {
  return tolerateMissingTable(async (): Promise<FavoriteResult> => {
    if (!on) {
      await run("UPDATE member_games SET favorite_at = NULL WHERE user_id = ? AND product_id = ? AND game_code = ?", userId, productId, gameCode);
      return { ok: true, on: false };
    }
    const mine = await q1<{ favorite_at: number | null }>("SELECT favorite_at FROM member_games WHERE user_id = ? AND product_id = ? AND game_code = ?", userId, productId, gameCode);
    if (mine?.favorite_at != null) return { ok: true, on: true };
    const count = await q1<{ n: number }>("SELECT COUNT(*) AS n FROM member_games WHERE user_id = ? AND favorite_at IS NOT NULL", userId);
    if (Number(count?.n ?? 0) >= FAVORITES_MAX) return { ok: false, error: "full" };
    await run(
      "INSERT INTO member_games (user_id, product_id, game_code, favorite_at) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE favorite_at = COALESCE(favorite_at, VALUES(favorite_at))",
      userId,
      productId,
      gameCode,
      now,
    );
    return { ok: true, on: true };
  }, { ok: false, error: "unavailable" });
}

type Row = { product_id: string; game_code: string; played_at: number | null; favorite_at: number | null; name: string; img: string | null };

/**
 * The member's rows, newest first: the games they opened last and their favourites, with each game's name and
 * picture. Only games still on offer show (a provider staff switched off, or a game it no longer lists, drops
 * out by itself and comes back with it). Null before the table exists: then the hearts stay away too.
 */
export async function myGames(userId: number): Promise<{ recent: FoundGame[]; favorites: FoundGame[] } | null> {
  const rows = await tolerateMissingTable<Row[] | null>(
    () =>
      q<Row>(
        `SELECT m.product_id, m.game_code, m.played_at, m.favorite_at, g.name, g.img
         FROM member_games m JOIN game_catalog g ON g.product_id = m.product_id AND g.code = m.game_code
         WHERE m.user_id = ? AND (m.favorite_at IS NOT NULL OR m.played_at IS NOT NULL)
         ORDER BY GREATEST(COALESCE(m.played_at, 0), COALESCE(m.favorite_at, 0)) DESC
         LIMIT 200`,
        userId,
      ),
    null,
  );
  if (rows === null) return null;
  if (rows.length === 0) return { recent: [], favorites: [] };
  const providers = new Map((await getLobby()).map((p) => [p.id, p]));
  const game = (r: Row): FoundGame[] => {
    const p = providers.get(r.product_id);
    return p ? [{ code: r.game_code, name: r.name, image: r.img, productId: p.id, provider: p.name }] : [];
  };
  const recent = rows
    .filter((r) => r.played_at !== null)
    .sort((a, b) => Number(b.played_at) - Number(a.played_at))
    .flatMap(game)
    .slice(0, RECENT_SHOWN);
  const favorites = rows
    .filter((r) => r.favorite_at !== null)
    .sort((a, b) => Number(b.favorite_at) - Number(a.favorite_at))
    .flatMap(game);
  return { recent, favorites };
}
