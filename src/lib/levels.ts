"use client";

import { useSiteInfo } from "@/lib/site-info";
import type { Member } from "@/lib/store";

/**
 * The member's VIP level as the back office set the levels up (/activities): the tier, the next one,
 * and the whole ladder. Null for guests and while staff have levels switched off.
 */
export function useTier(member: Member | null) {
  const levels = useSiteInfo()?.levels ?? null;
  if (!member || !levels || member.level === null || levels.tiers.length === 0) return null;
  const index = Math.min(member.level, levels.tiers.length - 1);
  return { index, tier: levels.tiers[index], next: levels.tiers[index + 1] ?? null, levels };
}
