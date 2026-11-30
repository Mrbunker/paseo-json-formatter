import { tokenizeJsonLine, type JsonLineIndex } from "./json-view.ts";

export type JsonSearchMatch = { line: number; start: number; end: number };

/** Map decoded UTF-16 string positions to their corresponding JSON source spans. */
function stringOffsets(raw: string): { starts: number[]; ends: number[] } {
  const starts: number[] = [], ends: number[] = [];
  for (let i = 1; i < raw.length - 1;) {
    const start = i;
    if (raw[i] === "\\") i += raw[i + 1] === "u" ? 6 : 2;
    else i++;
    starts.push(start); ends.push(i);
  }
  return { starts, ends };
}

/** Search semantic key/value text, and retain offsets for escaped JSON highlighting. */
export function findJsonMatches(index: JsonLineIndex, query: string): JsonSearchMatch[] {
  if (!query) return [];
  const expression = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
  const hits: JsonSearchMatch[] = [];
  for (let line = 0; line < index.lines.length; line++) {
    let offset = 0;
    for (const token of tokenizeJsonLine(index.lines[line])) {
      if (token.kind !== "punctuation") {
        const quoted = token.kind === "key" || token.kind === "string";
        const value = quoted ? JSON.parse(token.text) as string : token.text;
        expression.lastIndex = 0;
        let match: RegExpExecArray | null;
        let mapping: ReturnType<typeof stringOffsets> | undefined;
        while ((match = expression.exec(value))) {
          if (quoted && token.text.includes("\\")) mapping ??= stringOffsets(token.text);
          const start = mapping ? mapping.starts[match.index] : match.index + (quoted ? 1 : 0);
          const end = mapping ? mapping.ends[match.index + match[0].length - 1] : match.index + match[0].length + (quoted ? 1 : 0);
          hits.push({ line, start: offset + start, end: offset + end });
        }
      }
      offset += token.text.length;
    }
  }
  return hits;
}

export function revealJsonMatch(index: JsonLineIndex, collapsed: ReadonlySet<number>, line: number): ReadonlySet<number> {
  const next = new Set(collapsed);
  for (const start of collapsed) if (start < line && (index.folds.get(start) ?? -1) >= line) next.delete(start);
  return next;
}

export type TextSearchMatch = { start: number; end: number };

/** Source search also works on partial/invalid JSON and encoded string contents. */
export function findTextMatches(text: string, query: string): TextSearchMatch[] {
  if (!query) return [];
  const expression = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
  const hits: TextSearchMatch[] = [];
  let match: RegExpExecArray | null;
  while ((match = expression.exec(text))) hits.push({ start: match.index, end: match.index + match[0].length });
  return hits;
}
