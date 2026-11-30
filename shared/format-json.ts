import { FormatterError } from "./errors.ts";

export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };
export type FormatOptions = { parseScalars?: boolean; indent?: 2 | 4 };
export type FormatResult = { value: JsonValue; text: string; decodedStrings: number; maxDepth: number };
export const MAX_INPUT_LENGTH = 2_000_000;
const MAX_OUTPUT_LENGTH = 8_000_000;
const MAX_NODES = 200_000;

/** Decode every string layer, then visit all newly discovered children without recursion. */
export function formatJson(source: string, options: FormatOptions = {}): FormatResult {
  if (!source.trim()) throw new FormatterError("emptyInput");
  if (source.length > MAX_INPUT_LENGTH) throw new FormatterError("inputLimit");
  let root: JsonValue;
  try { root = JSON.parse(source); }
  catch (error) { throw new FormatterError("invalidJson", error instanceof Error ? error.message : String(error)); }
  const holder: { [key: string]: JsonValue } = { root };
  const stack: { parent: { [key: string]: JsonValue } | JsonValue[]; key: string | number; depth: number }[] = [
    { parent: holder, key: "root", depth: 0 },
  ];
  let decodedStrings = 0;
  let maxDepth = 0;
  let visited = 0;
  while (stack.length) {
    const { parent, key, depth } = stack.pop()!;
    if (++visited > MAX_NODES) throw new FormatterError("nodeLimit");
    maxDepth = Math.max(maxDepth, depth);
    let value = (parent as { [key: string]: JsonValue })[key];
    while (typeof value === "string") {
      const trimmed = value.trim();
      // Ordinary numeric / boolean / null strings are preserved unless explicitly requested.
      if (!options.parseScalars && !/^[\[{"]/.test(trimmed)) break;
      let parsed: JsonValue;
      try { parsed = JSON.parse(trimmed); } catch { break; }
      if (parsed === value) break;
      value = parsed;
      decodedStrings++;
      if (++visited > MAX_NODES) throw new FormatterError("nodeLimit");
    }
    // defineProperty also handles a JSON key named __proto__ as ordinary data.
    Object.defineProperty(parent, key, { value, writable: true, enumerable: true, configurable: true });
    if (value !== null && typeof value === "object") {
      const keys = Object.keys(value);
      for (let i = keys.length - 1; i >= 0; i--) stack.push({ parent: value, key: keys[i], depth: depth + 1 });
    }
  }
  return { value: holder.root, text: stringifyJson(holder.root, options.indent ?? 2), decodedStrings, maxDepth };
}

/** Iterative pretty printer avoids JSON.stringify's call-stack limit on deep objects. */
function stringifyJson(value: JsonValue, indent: number): string {
  type Task = { value: JsonValue; depth: number } | string;
  const tasks: Task[] = [{ value, depth: 0 }];
  const chunks: string[] = [];
  let length = 0;
  while (tasks.length) {
    const task = tasks.pop()!;
    if (typeof task === "string") {
      length += task.length;
      if (length > MAX_OUTPUT_LENGTH) throw new FormatterError("outputLimit");
      chunks.push(task);
      continue;
    }
    const { value: current, depth } = task;
    if (current === null || typeof current !== "object") {
      tasks.push(JSON.stringify(current));
      continue;
    }
    const array = Array.isArray(current);
    const keys = Object.keys(current);
    const open = array ? "[" : "{";
    const close = array ? "]" : "}";
    if (!keys.length) { tasks.push(open + close); continue; }
    const padding = " ".repeat((depth + 1) * indent);
    tasks.push("\n" + " ".repeat(depth * indent) + close);
    for (let i = keys.length - 1; i >= 0; i--) {
      if (i < keys.length - 1) tasks.push(",\n");
      tasks.push({ value: (current as { [key: string]: JsonValue })[keys[i]], depth: depth + 1 });
      tasks.push(padding + (array ? "" : JSON.stringify(keys[i]) + ": "));
    }
    tasks.push(open + "\n");
  }
  return chunks.join("");
}
