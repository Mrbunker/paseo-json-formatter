export type JsonToken = { text: string; kind: "key" | "string" | "number" | "literal" | "punctuation" };
export type JsonLine = { index: number; text: string; end?: number; collapsed?: boolean; suffix?: string };
export type JsonLineIndex = { lines: string[]; folds: Map<number, number>; maxLength: number };

/** Pretty JSON has one container boundary per line; strings escape embedded newlines. */
export function indexJsonLines(text: string): JsonLineIndex {
  const lines = text.split("\n");
  const folds = new Map<number, number>();
  const stack: number[] = [];
  let maxLength = 0;
  for (let i = 0; i < lines.length; i++) {
    maxLength = Math.max(maxLength, lines[i].length);
    if (/[{\[]$/.test(lines[i])) stack.push(i);
    else if (/^\s*[}\]],?$/.test(lines[i])) {
      const start = stack.pop();
      if (start !== undefined) folds.set(start, i);
    }
  }
  return { lines, folds, maxLength };
}

export function visibleJsonLines(index: JsonLineIndex, collapsed: ReadonlySet<number>): JsonLine[] {
  const rows: JsonLine[] = [];
  for (let i = 0; i < index.lines.length; i++) {
    const end = index.folds.get(i);
    const folded = end !== undefined && collapsed.has(i);
    rows.push({ index: i, text: index.lines[i], end, collapsed: folded,
      suffix: folded ? index.lines[end!].trim() : undefined });
    if (folded) i = end!;
  }
  return rows;
}

/** Tokenize complete JSON strings before punctuation so escaped quotes stay intact. */
export function tokenizeJsonLine(line: string): JsonToken[] {
  const tokens: JsonToken[] = [];
  const matcher = /"(?:\\.|[^"\\])*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|\b(?:true|false|null)\b|[^"\d\-tfn]+|./g;
  let match: RegExpExecArray | null;
  while ((match = matcher.exec(line))) {
    const text = match[0];
    const kind = text.startsWith('"') ? (/^\s*:/.test(line.slice(matcher.lastIndex)) ? "key" : "string") :
      /^-?\d/.test(text) ? "number" : /^(true|false|null)$/.test(text) ? "literal" : "punctuation";
    tokens.push({ text, kind });
  }
  return tokens;
}
