import { cx } from "@/lib/format";
import { bankByCode } from "@/server/rules/banks";

/** A bank's logo (96px WebP under public/banks, about 3 KB). Decorative: the bank's name always stands beside it. */
export function BankLogo({ code, size = 32, className }: { code: string | null | undefined; size?: number; className?: string }) {
  if (!code || !bankByCode(code)) return null;
  // A 3 KB file at its own size: nothing for the image optimiser to do.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/banks/${code}.webp`} alt="" width={size} height={size} loading="lazy" decoding="async" className={cx("shrink-0", className)} />;
}
