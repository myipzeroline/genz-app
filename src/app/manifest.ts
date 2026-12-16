import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";
import { getSiteInfo } from "@/server/public";

/**
 * What phones need to keep the site on the home screen as an app (the install bar asks for it):
 * the name under the icon follows the branding page, the icons are the logo's fox (public/brand, made from the owner's logo).
 */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const brand = (await getSiteInfo("th"))?.brand;
  const name = brand?.name ?? SITE.name;
  return {
    id: "/",
    name,
    short_name: name,
    description: brand?.description ?? "ครบทุกสนาม จบในเว็บเดียว สล็อต คาสิโน กีฬา หวย ยิงปลา บัญชีเดียวเล่นได้ทุกค่าย สมัครด้วยเบอร์มือถือ",
    lang: "th",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    // The page's own dark ground, so the app opens without a white flash.
    background_color: "#100b20",
    theme_color: "#100b20",
    icons: [
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/brand/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
