import { createLucideIcon } from "lucide-react";

/**
 * A poker chip drawn on lucide's 24-unit grid (the library has none): the rim, the inlay, and four notches
 * on the edge. Same stroke, caps and joins as every other icon on the site.
 */
export const PokerChip = createLucideIcon("poker-chip", [
  ["circle", { cx: "12", cy: "12", r: "10", key: "rim" }],
  ["circle", { cx: "12", cy: "12", r: "5", key: "inlay" }],
  ["path", { d: "M12 2v3", key: "n" }],
  ["path", { d: "M12 19v3", key: "s" }],
  ["path", { d: "M2 12h3", key: "w" }],
  ["path", { d: "M19 12h3", key: "e" }],
]);
