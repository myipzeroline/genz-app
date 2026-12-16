import { createLucideIcon } from "lucide-react";

/**
 * A poker chip drawn on lucide's 24-unit grid (the library has none): the rim, the inlay, and six edge
 * spots around the band between them (six-fold, so it reads as a chip, not a crosshair). Same stroke,
 * caps and joins as every other icon on the site.
 */
export const PokerChip = createLucideIcon("poker-chip", [
  ["circle", { cx: "12", cy: "12", r: "10", key: "rim" }],
  ["circle", { cx: "12", cy: "12", r: "4.5", key: "inlay" }],
  ["path", { d: "M12 2.5v3", key: "s1" }],
  ["path", { d: "M12 18.5v3", key: "s2" }],
  ["path", { d: "m3.77 7.25 2.6 1.5", key: "s3" }],
  ["path", { d: "m17.63 15.25 2.6 1.5", key: "s4" }],
  ["path", { d: "m3.77 16.75 2.6-1.5", key: "s5" }],
  ["path", { d: "m17.63 8.75 2.6-1.5", key: "s6" }],
]);
