import type { StaticImageData } from "next/image";
import type { ThemeId } from "@/server/theme";
import { ART_SET } from "./theme-art-set";

/*
 * The game icons and the painted art follow the colour theme staff choose: one set per family of themes,
 * painted from the original red-and-gold set by scripts/theme-art/make.mjs into
 * public/theme-art/<set>/<family> (reds take the family's colour; gold, skin, white and black stay as
 * painted). The page loads only the set of the theme in use; the layout says which (ArtFamilyProvider).
 */

export const ART_FAMILIES = ["violet", "red", "pink", "green", "blue", "black"] as const;
export type ArtFamily = (typeof ART_FAMILIES)[number];

/**
 * Each theme's family, by the colour of its ground; the black-and-gold and silver themes take graphite, pine
 * Christmas and the gala the original red and gold, silver Christmas the blue, the midnight New Year graphite
 * and gold. The back office holds the same map (THEME_ART).
 */
const FAMILY_OF: Record<ThemeId, ArtFamily> = {
  galaxy: "violet",
  cyber: "violet",
  ruby: "red",
  christmas: "red",
  gala: "red",
  vegas: "pink",
  pink: "pink",
  twilight: "pink",
  rosegold: "pink",
  temple: "green",
  aurora: "green",
  arena: "blue",
  ocean: "blue",
  space: "blue",
  frost: "blue",
  classic: "black",
  modern: "black",
  yellow: "black",
  platinum: "black",
  newyear: "black",
};

export const artFamilyOf = (theme: string | null | undefined): ArtFamily => FAMILY_OF[theme as ThemeId] ?? "violet";

/** Glossy 3D icons, 192px squares with the object fitted inside. */
export const GAME_ICONS = [
  "calendar",
  "card",
  "casino",
  "chat",
  "coin",
  "crown",
  "fire",
  "fishing",
  "gift",
  "handshake",
  "home",
  "medal-1",
  "medal-2",
  "medal-3",
  "money-bag",
  "party",
  "poker",
  "slot-machine",
  "sparkle",
  "sport",
  "trophy",
  "wallet",
  "wheel",
] as const;
export type GameIconName = (typeof GAME_ICONS)[number];

/**
 * Where a family's pictures are served from. The set's folder is named after its pictures, so a repainted
 * set gets new addresses and no saved copy (the image optimizer's, a browser's) can show the old ones.
 */
const familyDir = (family: ArtFamily) => `/theme-art/${ART_SET}/${family}`;

export const iconSrc = (family: ArtFamily, name: GameIconName) => `${familyDir(family)}/icons/${name}.webp`;

/**
 * The cut-out 3D objects of the art set, with their sizes (the same in every family). Most are the
 * sister site's (PussyMobi) drawings; envelope, games, handshake and wallet come from the earlier set
 * (the sources are listed at the top of scripts/theme-art/make.mjs).
 */
const ART_SIZE = {
  calendar: [278, 300],
  chest: [295, 300],
  coins: [305, 300],
  crown: [313, 300],
  envelope: [360, 333],
  games: [360, 297],
  gifts: [288, 300],
  handshake: [307, 280],
  megaphone: [274, 300],
  palace: [314, 300],
  trophy: [295, 300],
  wallet: [291, 293],
  wheel: [259, 300],
} as const satisfies Record<string, readonly [number, number]>;
export type ArtName = keyof typeof ART_SIZE;

/** A piece of art in a family's paint, shaped like a static image import (it has no blur placeholder). */
export function artImage(family: ArtFamily, name: ArtName): StaticImageData {
  const [width, height] = ART_SIZE[name];
  return { src: `${familyDir(family)}/art/obj-${name}.webp`, width, height };
}

/**
 * Wide painted scenes, with their sizes: the footer's night skyline, the stage the weekly podium stands on,
 * and the welcome over the sign-up card.
 */
const SCENE_SIZE = {
  skyline: [1600, 261],
  stage: [1440, 617],
  welcome: [1600, 533],
} as const satisfies Record<string, readonly [number, number]>;
export type SceneName = keyof typeof SCENE_SIZE;

export function sceneImage(family: ArtFamily, name: SceneName): StaticImageData {
  const [width, height] = SCENE_SIZE[name];
  return { src: `${familyDir(family)}/scenes/scene-${name}.webp`, width, height };
}
