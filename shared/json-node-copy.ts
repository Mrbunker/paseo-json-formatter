import { createScanner } from "./vendor/jsonc-scanner.js";

export type JsonCopyNode = {
  parent?: JsonCopyNode;
  segment?: string | number;
  start: number;
  end: number;
  indent: number;
  type: "object" | "array" | "string" | "primitive";
};
export type NodeCopyKind = "path" | "value" | "json";
const token = { object: 1, objectEnd: 2, array: 3, arrayEnd: 4, comma: 5, colon: 6,
  null: 7, true: 8, false: 9, string: 10, number: 11, eof: 17 };

/** Index formatted JSON without recursive parsing or storing a path per descendant. */
export function indexJsonCopyNodes(text: string): Map<number, JsonCopyNode> {
  const scanner = createScanner(text, true);
  const nodes = new Map<number, JsonCopyNode>();
  const frames: { node: JsonCopyNode; nextIndex: number; key?: string; expectsKey: boolean }[] = [];
  let lineStart = 0;
  let lastLine = 0;
  for (let kind = scanner.scan(); kind !== token.eof; kind = scanner.scan()) {
    const line = scanner.getTokenStartLine();
    const start = scanner.getTokenOffset();
    if (line !== lastLine) { lineStart = text.lastIndexOf("\n", start - 1) + 1; lastLine = line; }
    const frame = frames[frames.length - 1];
    if (kind === token.objectEnd || kind === token.arrayEnd) {
      const current = frames.pop();
      if (current) { current.node.end = start + scanner.getTokenLength(); nodes.set(line, current.node); }
      continue;
    }
    if (kind === token.comma) { if (frame?.node.type === "object") frame.expectsKey = true; continue; }
    if (kind === token.colon) continue;
    if (kind === token.string && frame?.node.type === "object" && frame.expectsKey) {
      frame.key = scanner.getTokenValue(); frame.expectsKey = false; continue;
    }
    if (![token.object, token.array, token.string, token.number, token.true, token.false, token.null].includes(kind)) continue;
    const segment = frame?.node.type === "array" ? frame.nextIndex++ : frame?.key;
    const node: JsonCopyNode = {
      parent: frame?.node, segment, start, end: start + scanner.getTokenLength(),
      indent: /^ */.exec(text.slice(lineStart, start))![0].length,
      type: kind === token.object ? "object" : kind === token.array ? "array" : kind === token.string ? "string" : "primitive",
    };
    nodes.set(line, node);
    if (kind === token.object || kind === token.array) frames.push({ node, nextIndex: 0, expectsKey: kind === token.object });
  }
  return nodes;
}

export function jsonNodePath(node: JsonCopyNode): string {
  const parts: (string | number)[] = [];
  for (let current = node; current.parent; current = current.parent) parts.push(current.segment!);
  return "$" + parts.reverse().map((part) => typeof part === "number" ? `[${part}]` :
    /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(part) ? `.${part}` : `[${JSON.stringify(part)}]`).join("");
}

export function jsonNodeCopyText(text: string, node: JsonCopyNode, kind: NodeCopyKind): string {
  if (kind === "path") return jsonNodePath(node);
  const raw = text.slice(node.start, node.end);
  if (kind === "json") return raw.split("\n").map((line, i) => i === 0 ? line : line.slice(node.indent)).join("\n");
  if (node.type === "string") return JSON.parse(raw) as string;
  // Compact object/array values using token offsets, preserving numeric precision and strings.
  if (node.type === "object" || node.type === "array") {
    const scanner = createScanner(raw, true);
    const chunks: string[] = [];
    for (let kind = scanner.scan(); kind !== token.eof; kind = scanner.scan()) {
      chunks.push(raw.slice(scanner.getTokenOffset(), scanner.getTokenOffset() + scanner.getTokenLength()));
    }
    return chunks.join("");
  }
  return raw;
}
