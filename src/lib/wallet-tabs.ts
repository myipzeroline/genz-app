/** The wallet page's tabs, in order; each is also the address's #hash that opens it (/wallet#withdraw). */
export const WALLET_TABS = ["deposit", "withdraw", "rewards", "history", "account"] as const;
export type WalletTab = (typeof WALLET_TABS)[number];

export const isWalletTab = (value: string): value is WalletTab => (WALLET_TABS as readonly string[]).includes(value);

const EVENT = "pk-wallet-tab";

/**
 * Opens a tab on the wallet page when it is already on screen. Links into the wallet carry the #hash
 * for arriving from other pages; a hash-only change on the same page reaches no one, hence this.
 */
export function showWalletTab(tab: WalletTab) {
  window.dispatchEvent(new CustomEvent<WalletTab>(EVENT, { detail: tab }));
}

export function onWalletTab(listener: (tab: WalletTab) => void) {
  const handle = (event: Event) => listener((event as CustomEvent<WalletTab>).detail);
  window.addEventListener(EVENT, handle);
  return () => window.removeEventListener(EVENT, handle);
}
