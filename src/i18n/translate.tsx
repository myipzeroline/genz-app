import { Fragment, type ReactNode } from "react";

/**
 * Messages are keyed by the Thai source text, so Thai needs no file and any missing entry
 * falls back to Thai. Placeholders look like {name}.
 */
export type Messages = Readonly<Record<string, string>>;
export type Vars = Readonly<Record<string, string | number>>;

const PLACEHOLDER = /\{(\w+)\}/g;

export function translate(messages: Messages, key: string, vars?: Vars) {
  const text = messages[key] ?? key;
  if (!vars) return text;
  return text.replace(PLACEHOLDER, (match, name: string) => (name in vars ? String(vars[name]) : match));
}

/** Like translate, but placeholders can be elements, e.g. a highlighted amount inside a sentence. */
export function translateRich(messages: Messages, key: string, parts: Readonly<Record<string, ReactNode>>) {
  const text = messages[key] ?? key;
  const out: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(PLACEHOLDER)) {
    const index = match.index ?? 0;
    if (index > last) out.push(text.slice(last, index));
    const name = match[1];
    out.push(name in parts ? <Fragment key={`${name}-${index}`}>{parts[name]}</Fragment> : match[0]);
    last = index + match[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
