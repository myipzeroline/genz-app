"use client";

import { createContext, use, useMemo, type ReactNode } from "react";
import { localizePath, type Locale } from "./config";
import { translate, translateRich, type Messages, type Vars } from "./translate";

type I18nValue = { locale: Locale; messages: Messages };

const I18nContext = createContext<I18nValue | null>(null);

/** Receives only the current language's messages from the root layout. */
export function I18nProvider({ locale, messages, children }: I18nValue & { children: ReactNode }) {
  const value = useMemo(() => ({ locale, messages }), [locale, messages]);
  return <I18nContext value={value}>{children}</I18nContext>;
}

export function useI18n() {
  const value = use(I18nContext);
  if (!value) throw new Error("useI18n must be used inside <I18nProvider>");
  return useMemo(() => {
    const { locale, messages } = value;
    return {
      locale,
      /** Translate a Thai source string */
      t: (key: string, vars?: Vars) => translate(messages, key, vars),
      /** Translate with elements in the placeholders */
      rich: (key: string, parts: Readonly<Record<string, ReactNode>>) => translateRich(messages, key, parts),
      /** Link to an app path in the current language */
      href: (path: string) => localizePath(locale, path),
    };
  }, [value]);
}
