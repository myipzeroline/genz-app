import Image, { type StaticImageData } from "next/image";
import calendar from "@/assets/icons/calendar.webp";
import card from "@/assets/icons/card.webp";
import casino from "@/assets/icons/casino.webp";
import chat from "@/assets/icons/chat.webp";
import coin from "@/assets/icons/coin.webp";
import crown from "@/assets/icons/crown.webp";
import fire from "@/assets/icons/fire.webp";
import fishing from "@/assets/icons/fishing.webp";
import gift from "@/assets/icons/gift.webp";
import handshake from "@/assets/icons/handshake.webp";
import home from "@/assets/icons/home.webp";
import lotto from "@/assets/icons/lotto.webp";
import medal1 from "@/assets/icons/medal-1.webp";
import medal2 from "@/assets/icons/medal-2.webp";
import medal3 from "@/assets/icons/medal-3.webp";
import moneyBag from "@/assets/icons/money-bag.webp";
import party from "@/assets/icons/party.webp";
import poker from "@/assets/icons/poker.webp";
import slotMachine from "@/assets/icons/slot-machine.webp";
import sparkle from "@/assets/icons/sparkle.webp";
import sport from "@/assets/icons/sport.webp";
import support from "@/assets/icons/support.webp";
import trophy from "@/assets/icons/trophy.webp";
import wallet from "@/assets/icons/wallet.webp";
import wheel from "@/assets/icons/wheel.webp";
import { cx } from "@/lib/format";

/**
 * Imported rather than served from public/: each file's address carries a hash of its contents, so a
 * redrawn icon reaches every phone at once instead of waiting out the image caches.
 */
const ICONS = {
  fire,
  sparkle,
  "money-bag": moneyBag,
  "slot-machine": slotMachine,
  wheel,
  calendar,
  crown,
  handshake,
  trophy,
  home,
  gift,
  wallet,
  chat,
  support,
  coin,
  party,
  // Places in a ranking
  "medal-1": medal1,
  "medal-2": medal2,
  "medal-3": medal3,
  // The game lobby's categories
  sport,
  casino,
  card,
  poker,
  lotto,
  fishing,
} satisfies Record<string, StaticImageData>;

export type GameIconName = keyof typeof ICONS;

type GameIconProps = {
  name: GameIconName;
  size: number;
  className?: string;
  preload?: boolean;
};

/**
 * Glossy 3D icon from the site's painted art set (src/assets/icons, 192px squares with the object fitted
 * inside, 172px across; the Genz789 set is described in docs/art-prompts.md). Decorative: always paired
 * with visible text.
 */
export function GameIcon({ name, size, className, preload }: GameIconProps) {
  return (
    <Image
      src={ICONS[name]}
      alt=""
      width={size}
      height={size}
      preload={preload}
      draggable={false}
      className={cx("select-none", className)}
    />
  );
}
