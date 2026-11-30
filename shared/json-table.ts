import { indexJsonCopyNodes, type JsonCopyNode } from "./json-node-copy.ts";
import type { JsonValue } from "./format-json.ts";

export type JsonTableIndex = { arrays: JsonCopyNode[]; children: Map<JsonCopyNode, JsonCopyNode[]> };
export type JsonTableColumn = { key: string | null; path: string[]; label: string };
export type JsonTableRow = { index: number; node: JsonCopyNode; cells: Map<string | null, JsonCopyNode> };
export type JsonTableModel = { columns: JsonTableColumn[]; rows: JsonTableRow[] };
export const jsonTableColumnKey = (path: string[]): string => JSON.stringify(path);

export function hasJsonArray(value: JsonValue): boolean {
  const stack = [value];
  while (stack.length) {
    const current = stack.pop();
    if (Array.isArray(current)) return true;
    if (current && typeof current === "object") for (const child of Object.values(current)) stack.push(child);
  }
  return false;
}

export function indexJsonTables(text: string): JsonTableIndex {
  const nodes = new Set(indexJsonCopyNodes(text).values());
  const arrays: JsonCopyNode[] = [];
  const children = new Map<JsonCopyNode, JsonCopyNode[]>();
  for (const node of nodes) {
    if (node.type === "array") arrays.push(node);
    if (node.parent) {
      let siblings = children.get(node.parent);
      if (!siblings) { siblings = []; children.set(node.parent, siblings); }
      siblings.push(node);
    }
  }
  return { arrays, children };
}

export function defaultJsonTableArray(index: JsonTableIndex): number | null {
  const root = index.arrays.findIndex((array) => !array.parent);
  return root >= 0 ? root : index.arrays.length === 1 ? 0 : null;
}

function columnLabel(path: string[]): string {
  return path.map((part, i) => /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(part) ? (i ? "." : "") + part : `[${JSON.stringify(part)}]`).join("");
}

/** Flatten nested objects into path columns, preserving arrays and original copy nodes. */
export function jsonTableModel(index: JsonTableIndex, array: JsonCopyNode): JsonTableModel {
  const columns = new Map<string | null, JsonTableColumn>();
  const rows = (index.children.get(array) ?? []).map((node) => {
    const cells = new Map<string | null, JsonCopyNode>([[null, node]]);
    if (node.type === "object") {
      const stack = [...(index.children.get(node) ?? [])].reverse().map((field) => ({ node: field, path: [String(field.segment)] }));
      while (stack.length) {
        const field = stack.pop()!;
        const key = jsonTableColumnKey(field.path);
        cells.set(key, field.node);
        const children = index.children.get(field.node) ?? [];
        if (field.node.type === "object" && children.length) {
          for (let i = children.length - 1; i >= 0; i--) stack.push({ node: children[i], path: [...field.path, String(children[i].segment)] });
        } else if (!columns.has(key)) columns.set(key, { key, path: field.path, label: columnLabel(field.path) });
      }
    } else if (!columns.has(null)) columns.set(null, { key: null, path: [], label: "" });
    return { index: Number(node.segment), node, cells };
  });
  if (!columns.size && rows.length) columns.set(null, { key: null, path: [], label: "" });
  return { columns: [...columns.values()], rows };
}

export function jsonTableCell(text: string, node: JsonCopyNode, index: JsonTableIndex): { text: string; kind: "key" | "string" | "number" | "literal" | "punctuation" } {
  if (node.type === "object" || node.type === "array") {
    const count = (index.children.get(node) ?? []).length;
    return { text: count ? `${node.type === "object" ? "{" : "["} ${count} ${node.type === "object" ? "}" : "]"}` : node.type === "object" ? "{}" : "[]", kind: "punctuation" };
  }
  const raw = text.slice(node.start, node.end);
  return { text: node.type === "string" ? JSON.parse(raw) as string : raw, kind: node.type === "string" ? "string" : /^(true|false|null)$/.test(raw) ? "literal" : "number" };
}

export const clampTableColumnWidth = (width: number): number => Math.max(64, Math.min(640, Math.round(width)));

export function estimateTableWidths(text: string, index: JsonTableIndex, model: JsonTableModel): number[] {
  return model.columns.map((column) => {
    let length = column.key === null ? 5 : column.label.length;
    const count = Math.min(80, model.rows.length);
    for (let i = 0; i < count; i++) {
      const row = model.rows[Math.floor(i * model.rows.length / count)];
      const node = row.cells.get(column.key);
      if (node) length = Math.max(length, Math.min(40, jsonTableCell(text, node, index).text.length));
    }
    return Math.max(80, Math.min(320, Math.ceil(length * 7.3 + 32)));
  });
}

/** Variable-width column window with one extra column on each side. */
export function tableColumnWindow(widths: number[], offset: number, viewport: number): { first: number; end: number; left: number; total: number } {
  const positions = [0];
  for (const width of widths) positions.push(positions[positions.length - 1] + width);
  let first = 0;
  while (first < widths.length && positions[first + 1] <= offset) first++;
  first = Math.max(0, first - 1);
  let end = first;
  while (end < widths.length && positions[end] < offset + viewport) end++;
  end = Math.min(widths.length, end + 1);
  return { first, end, left: positions[first], total: positions[widths.length] };
}
