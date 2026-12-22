"use client";

import Image, { type ImageProps } from "next/image";
import { createContext, use, type ReactNode } from "react";
import { artImage, sceneImage, type ArtFamily, type ArtName, type SceneName } from "./theme-art";

/** The art family of the theme in use, from the root layout (which also sets <html data-theme>). */
const ArtFamilyContext = createContext<ArtFamily>("violet");

export function ArtFamilyProvider({ family, children }: { family: ArtFamily; children: ReactNode }) {
  return <ArtFamilyContext value={family}>{children}</ArtFamilyContext>;
}

export const useArtFamily = () => use(ArtFamilyContext);

/** A piece of the painted art set in the theme's paint. */
export const useArt = (name: ArtName) => artImage(use(ArtFamilyContext), name);

/** A wide painted scene in the theme's paint. */
export const useScene = (name: SceneName) => sceneImage(use(ArtFamilyContext), name);

/** A piece of the painted art set drawn as an image, in the theme's paint (usable from server components). */
export function ArtImage({ name, alt = "", ...props }: Omit<ImageProps, "src" | "alt"> & { name: ArtName; alt?: string }) {
  return <Image src={useArt(name)} alt={alt} draggable={false} {...props} />;
}
