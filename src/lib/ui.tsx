"use client";

import { createContext, use, useMemo, useState, type ReactNode } from "react";
import type { TransferGameId } from "@/lib/transfer-games";

export type SheetName = "auth" | "contact" | "account" | "language" | "transfer";
export type AuthMode = "login" | "register";

type UIContextValue = {
  sheet: SheetName | null;
  authMode: AuthMode;
  /** increments every time the auth sheet opens so the form starts fresh */
  authSession: number;
  /** a phone number typed before the sheet opened (the home page's sign-up field), for this opening only */
  authPhone: string;
  openAuth: (mode?: AuthMode, phone?: string) => void;
  setAuthMode: (mode: AuthMode) => void;
  openContact: () => void;
  openAccount: () => void;
  openLanguage: () => void;
  /** Pussy888 or 918Kiss: the member's account there, and moving money in and out */
  transferGame: TransferGameId;
  /** which way the sheet opens: money into the game, or back out of it (from the withdraw screen) */
  transferDirection: "in" | "out";
  /** increments every time the sheet opens, so it starts fresh (balance read again, password hidden) */
  transferSession: number;
  openTransfer: (game: TransferGameId, direction?: "in" | "out") => void;
  closeSheet: () => void;
};

const UIContext = createContext<UIContextValue | null>(null);

export function UIProvider({ children }: { children: ReactNode }) {
  const [sheet, setSheet] = useState<SheetName | null>(null);
  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const [authSession, setAuthSession] = useState(0);
  const [authPhone, setAuthPhone] = useState("");
  const [transferGame, setTransferGame] = useState<TransferGameId>("pussy888");
  const [transferDirection, setTransferDirection] = useState<"in" | "out">("in");
  const [transferSession, setTransferSession] = useState(0);

  const value = useMemo<UIContextValue>(
    () => ({
      sheet,
      authMode,
      authSession,
      authPhone,
      openAuth: (mode = "login", phone = "") => {
        setAuthMode(mode);
        setAuthPhone(phone);
        setAuthSession((n) => n + 1);
        setSheet("auth");
      },
      setAuthMode,
      openContact: () => setSheet("contact"),
      openAccount: () => setSheet("account"),
      openLanguage: () => setSheet("language"),
      transferGame,
      transferDirection,
      transferSession,
      openTransfer: (game, direction = "in") => {
        setTransferGame(game);
        setTransferDirection(direction);
        setTransferSession((n) => n + 1);
        setSheet("transfer");
      },
      closeSheet: () => setSheet(null),
    }),
    [sheet, authMode, authSession, authPhone, transferGame, transferDirection, transferSession],
  );

  return <UIContext value={value}>{children}</UIContext>;
}

export function useUI() {
  const value = use(UIContext);
  if (!value) throw new Error("useUI must be used inside <UIProvider>");
  return value;
}
