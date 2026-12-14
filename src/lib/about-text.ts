/** A piece of the home page's text (staff write it on the back office's branding page). */
export type AboutBlock =
  | { kind: "heading"; text: string }
  | { kind: "paragraph"; lines: string[] }
  | { kind: "list"; items: string[] };

/**
 * The home page's text as staff typed it, in blocks: a blank line ends a paragraph (single line breaks stay
 * inside it), a line starting "## " is a subheading, and lines starting "- " (or "• ") make a list.
 */
export function aboutBlocks(text: string): AboutBlock[] {
  const blocks: AboutBlock[] = [];
  let open: AboutBlock | null = null;
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) {
      open = null;
      continue;
    }
    if (line.startsWith("##")) {
      const heading = line.replace(/^#+/, "").trim();
      if (heading) blocks.push({ kind: "heading", text: heading });
      open = null;
      continue;
    }
    if (/^[-•]\s/.test(line)) {
      const item = line.slice(1).trim();
      if (open?.kind === "list") open.items.push(item);
      else {
        open = { kind: "list", items: [item] };
        blocks.push(open);
      }
      continue;
    }
    if (open?.kind === "paragraph") open.lines.push(line);
    else {
      open = { kind: "paragraph", lines: [line] };
      blocks.push(open);
    }
  }
  return blocks;
}

/** Where the text folds: everything up to its first paragraph shows, the rest opens on “read more”. */
export function foldAt(blocks: AboutBlock[]): number {
  const first = blocks.findIndex((b) => b.kind !== "heading");
  return first === -1 ? blocks.length : first + 1;
}
