import { notFound } from "next/navigation";

/*
 * Any unknown path inside a language renders that language's not-found page, inside the site chrome.
 * The page always throws, so there is no UI for Instant Navigation validation to check.
 */
export const instant = false;

export default function MissingPage() {
  notFound();
}
