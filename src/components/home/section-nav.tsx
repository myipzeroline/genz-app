"use client";

import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/i18n/client";
import { cx } from "@/lib/format";
import { useReducedMotion } from "@/lib/motion";
import type { TournamentBoard } from "@/server/public";
import { GameIcon, type GameIconName } from "../game-icon";
import { ACTIVITY_CHIPS, ReadyDot, useActivityCards } from "./activity-hub";

/** The page's own sections: the chip of the one in view is lit. */
const PLACES = [
  { id: "games", label: "เกม", icon: "slot-machine" },
  { id: "activities", label: "กิจกรรม", icon: "lucky-cat" },
  { id: "winners", label: "ผู้ชนะ", icon: "trophy" },
] as const satisfies ReadonlyArray<{
  id: string;
  label: string;
  icon: GameIconName;
}>;

type PlaceId = (typeof PLACES)[number]["id"];

const chip =
  "relative flex min-h-11 items-center gap-1.5 rounded-full border py-1 pr-4 pl-1.5 text-sm font-semibold transition-colors";

export function SectionNav({
  hasWinners = true,
  board,
}: {
  hasWinners?: boolean;
  board: TournamentBoard | null;
}) {
  const [active, setActive] = useState<PlaceId>("games");
  const listRef = useRef<HTMLUListElement>(null);
  const reduced = useReducedMotion();
  const { t } = useI18n();
  const cards = useActivityCards(board, false);
  const places = PLACES.filter(
    (p) =>
      (p.id !== "winners" || hasWinners) &&
      (p.id !== "activities" || cards.length > 0),
  );

  // Light the section sitting just under the sticky bars.
  useEffect(() => {
    const visible = new Map<string, boolean>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          visible.set(entry.target.id, entry.isIntersecting);
        const first = PLACES.find((p) => visible.get(p.id));
        if (first) setActive(first.id);
      },
      { rootMargin: "-132px 0px -55% 0px" },
    );
    for (const place of PLACES) {
      const element = document.getElementById(place.id);
      if (element) observer.observe(element);
    }
    return () => observer.disconnect();
  }, []);

  // Keep the lit chip in view without moving the page.
  useEffect(() => {
    const list = listRef.current;
    const lit = list?.querySelector<HTMLElement>(`[data-section="${active}"]`);
    if (!list || !lit) return;
    list.scrollTo({
      left: lit.offsetLeft - (list.clientWidth - lit.offsetWidth) / 2,
      behavior: reduced ? "auto" : "smooth",
    });
  }, [active, reduced]);

  const place = (p: (typeof PLACES)[number]) => {
    const current = active === p.id;
    return (
      <li key={p.id} className="shrink-0">
        <a
          href={`#${p.id}`}
          data-section={p.id}
          aria-current={current ? "location" : undefined}
          onClick={() => setActive(p.id)}
          className={cx(
            chip,
            current
              ? "border-gold-600 bg-ruby-800 text-gold-300"
              : "border-velvet-700 bg-velvet-900 text-mist hover:text-cream",
          )}
        >
          <GameIcon
            name={p.icon}
            size={28}
            className={cx("size-7", current && "float-soft")}
          />
          {t(p.label)}
        </a>
      </li>
    );
  };

  return (
    <nav
      aria-label={t("ทางลัดในหน้านี้")}
      className="sticky top-16 z-(--z-sticky) mt-5 border-b border-velvet-800 bg-velvet-950"
    >
      <ul
        ref={listRef}
        className="no-scrollbar flex gap-2 overflow-x-auto px-4 py-2"
      >
        {places.filter((p) => p.id !== "winners").map(place)}
        {/* Shortcuts straight into an activity (it opens over the page), between the activities and the winners */}
        {cards.map((c) => (
          <li key={c.id} className="shrink-0">
            <a
              href={`#${c.id}`}
              aria-haspopup="dialog"
              className={cx(
                chip,
                "border-velvet-700 bg-velvet-900 text-mist hover:text-cream",
              )}
            >
              <GameIcon
                name={ACTIVITY_CHIPS[c.id].icon}
                size={28}
                className="size-7"
              />
              {t(ACTIVITY_CHIPS[c.id].label)}
              {c.tone === "ready" ? (
                <ReadyDot className="absolute -top-0.5 -right-0.5" />
              ) : null}
            </a>
          </li>
        ))}
        {places.filter((p) => p.id === "winners").map(place)}
      </ul>
    </nav>
  );
}
