import type { Metadata } from "next";
import { WalletScreen } from "@/components/wallet/wallet-screen";
import { languageAlternates, localizePath } from "@/i18n/config";
import { getI18n, getLocale } from "@/i18n/server";
import { getPromotions } from "@/server/public";

export async function generateMetadata(): Promise<Metadata> {
  const { locale, t } = await getI18n();
  return {
    title: t("ฝาก-ถอน"),
    alternates: { canonical: localizePath(locale, "/wallet"), languages: languageAlternates("/wallet") },
  };
}

/** Deposit, withdraw, rewards and the pussy888 sign-in. The member's own figures load in the browser (/api/me). */
export default async function WalletPage() {
  const promotions = await getPromotions(await getLocale());
  return <WalletScreen promotions={promotions} />;
}
