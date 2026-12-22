"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n } from "@/i18n/client";
import { unlocalizePath } from "@/i18n/config";
import { cx } from "@/lib/format";
import { useUI } from "@/lib/ui";
import { GameIcon, type GameIconName } from "./game-icon";

const itemClass =
  "flex min-h-[3.75rem] w-full flex-col items-center justify-center gap-0.5 text-[0.75rem] font-medium transition-colors";

/* The painted icons, in the theme's paint. Inactive ones sit back a little (dimmer, less saturated); the
   current tab lifts and keeps its gold label and a gold dot under it */
const iconClass = (active: boolean) =>
  cx(
    "size-7 transition-[translate,scale,opacity,filter] duration-200 ease-out-quart",
    active ? "-translate-y-0.5 scale-110" : "opacity-80 saturate-[0.7] group-hover:opacity-100 group-hover:saturate-100",
  );

function NavLink({ href, label, icon, active }: { href: string; label: string; icon: GameIconName; active: boolean }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cx("group", itemClass, active ? "text-gold-300" : "text-mist hover:text-cream")}
    >
      <GameIcon name={icon} size={28} className={iconClass(active)} />
      <span>{label}</span>
      <span className={cx("h-1 w-4 rounded-full", active ? "bg-gold-400" : "bg-transparent")} aria-hidden />
    </Link>
  );
}

export function BottomNav() {
  const path = unlocalizePath(usePathname());
  const { openContact } = useUI();
  const { t, href } = useI18n();

  return (
    // A bar that floats above the page's foot, edged in gold
    <nav aria-label={t("เมนูหลัก")} className="fixed inset-x-0 bottom-0 z-(--z-nav) mx-auto w-full max-w-[30rem] px-2 pb-[calc(0.375rem+env(safe-area-inset-bottom))]">
      <ul className="grid grid-cols-5 items-end rounded-2xl border border-gold-600/70 bg-velvet-900 px-1 shadow-[0_0.75rem_2rem_oklch(0.04_0.03_var(--velvet-h)/0.75)]">
        <li>
          <NavLink href={href("/")} label={t("หน้าแรก")} icon="home" active={path === "/"} />
        </li>
        <li>
          <NavLink href={href("/promotions")} label={t("โปรโมชั่น")} icon="gift" active={path === "/promotions"} />
        </li>
        <li className="flex justify-center">
          {/* The games, one tap away: the painted slot machine on a medallion of the theme's ground, ringed in gold and breathing light */}
          <Link href={href("/#games")} className="group -mt-7 flex flex-col items-center gap-1 pb-2">
            <span className="glow-pulse relative rounded-full">
              <span className="grid size-16 place-items-center rounded-full bg-[radial-gradient(circle_at_50%_30%,var(--color-velvet-600),var(--color-velvet-850)_78%)] shadow-[inset_0_1px_0_oklch(1_0_0/0.25),inset_0_0_0_3px_var(--color-gold-400),0_0.5rem_1.25rem_oklch(0.04_0.03_var(--velvet-h)/0.6)] transition-transform duration-200 group-active:scale-95">
                <GameIcon name="slot-machine" size={44} className="size-11" />
              </span>
            </span>
            <span className="text-[0.75rem] font-semibold text-gold-300">{t("เข้าเล่น")}</span>
          </Link>
        </li>
        <li>
          <NavLink href={href("/wallet")} label={t("ฝาก-ถอน")} icon="wallet" active={path === "/wallet"} />
        </li>
        <li>
          <button type="button" onClick={openContact} className={cx("group", itemClass, "text-mist hover:text-cream")}>
            <GameIcon name="chat" size={28} className={iconClass(false)} />
            <span>{t("ติดต่อเรา")}</span>
            <span className="h-1 w-1" aria-hidden />
          </button>
        </li>
      </ul>
    </nav>
  );
}
