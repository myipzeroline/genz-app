import { isHistoryTab, type HistoryTab } from "@/lib/history";

/**
 * The wallet page's tabs, in order; each is also the address's #hash that opens it (/wallet#withdraw). The
 * history tab can name one of its histories after a colon (/wallet#history:game, lib/history).
 */
export const WALLET_TABS = ["deposit", "withdraw", "rewards", "history", "account"] as const;
export type WalletTab = (typeof WALLET_TABS)[number];

export const isWalletTab = (value: string): value is WalletTab => (WALLET_TABS as readonly string[]).includes(value);

/** The tab an address's #hash asks for, and for the history tab which history. */
export function walletAddress(hash: string): { tab: WalletTab | null; history: HistoryTab | null } {
  const [tab = "", history] = decodeURIComponent(hash.replace(/^#/, "")).split(":");
  return { tab: isWalletTab(tab) ? tab : null, history: tab === "history" && isHistoryTab(history) ? history : null };
}

/** The address of a wallet tab, or of one history (/wallet#history:withdraw). */
export const walletHref = (tab: WalletTab, history?: HistoryTab) => `/wallet#${tab}${history ? `:${history}` : ""}`;

const EVENT = "pk-wallet-tab";

type WalletTabEvent = { tab: WalletTab; history?: HistoryTab };

/**
 * Opens a tab on the wallet page (and a history in the history tab) when it is already on screen. Links into
 * the wallet carry the #hash for arriving from other pages; a hash-only change on the same page reaches no
 * one, hence this.
 */
export function showWalletTab(tab: WalletTab, history?: HistoryTab) {
  window.dispatchEvent(new CustomEvent<WalletTabEvent>(EVENT, { detail: { tab, history } }));
}

export function onWalletTab(listener: (tab: WalletTab, history: HistoryTab | undefined) => void) {
  const handle = (event: Event) => {
    const { tab, history } = (event as CustomEvent<WalletTabEvent>).detail;
    listener(tab, history);
  };
  window.addEventListener(EVENT, handle);
  return () => window.removeEventListener(EVENT, handle);
}
