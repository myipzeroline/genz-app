import type { Metadata } from "next";
import { ActivityHub } from "@/components/home/activity-hub";
import { HeroActions } from "@/components/home/hero-actions";
import { JoinOpener } from "@/components/home/join-opener";
import { PlayGate } from "@/components/home/play-gate";
import { PromoCarousel } from "@/components/home/promo-carousel";
import { SectionNav } from "@/components/home/section-nav";
import { SiteAbout } from "@/components/home/site-about";
import { WelcomeBack } from "@/components/home/welcome-back";
import { WinTicker } from "@/components/home/win-ticker";
import { Winners } from "@/components/home/winners";
import { languageAlternates, localizePath } from "@/i18n/config";
import { getI18n, getLocale } from "@/i18n/server";
import { SITE } from "@/lib/site";
import { getBanners, getHomeAbout, getLobbyGames, getPromotions, getRecentWins, getSiteInfo, getTicker, getTournamentBoard } from "@/server/public";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return { alternates: { canonical: localizePath(locale, "/"), languages: languageAlternates("/") } };
}

export default async function HomePage() {
  const { locale, t } = await getI18n();
  const [banners, wins, games, site, ticker, board, about, promotions] = await Promise.all([
    getBanners(locale),
    getRecentWins(),
    getLobbyGames(locale),
    getSiteInfo(locale),
    getTicker(locale),
    getTournamentBoard(),
    getHomeAbout(locale),
    getPromotions(locale),
  ]);
  const brand = site?.brand.name ?? SITE.name;
  return (
    <>
      <h1 className="sr-only">{t("{name} เว็บเกม pussy888", { name: brand })}</h1>
      <JoinOpener />
      <WinTicker items={ticker} />
      <PromoCarousel banners={banners} />
      <HeroActions />
      <SectionNav hasWinners={wins.winners.length >= 3} board={board} />
      <PlayGate games={games} />
      <ActivityHub board={board} />
      <Winners winners={wins.winners} />
      <SiteAbout about={about} brand={brand} />
      <WelcomeBack offers={promotions.filter((p) => p.awayDays > 0 && p.bonusPercent > 0)} />
    </>
  );
}
