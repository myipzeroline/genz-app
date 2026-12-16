"use client";

import { createContext, use, useMemo, useState, type ReactNode } from "react";

export type SheetName = "auth" | "contact" | "account" | "language";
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
  closeSheet: () => void;
};

const UIContext = createContext<UIContextValue | null>(null);

export function UIProvider({ children }: { children: ReactNode }) {
  const [sheet, setSheet] = useState<SheetName | null>(null);
  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const [authSession, setAuthSession] = useState(0);
  const [authPhone, setAuthPhone] = useState("");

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
      closeSheet: () => setSheet(null),
    }),
    [sheet, authMode, authSession, authPhone],
  );

  return <UIContext value={value}>{children}</UIContext>;
}

export function useUI() {
  const value = use(UIContext);
  if (!value) throw new Error("useUI must be used inside <UIProvider>");
  return value;
}
