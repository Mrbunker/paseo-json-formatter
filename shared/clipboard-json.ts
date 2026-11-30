import { MAX_INPUT_LENGTH } from "./format-json.ts";

/** Accept valid JSON without changing the clipboard's original formatting. */
export function clipboardJson(text: string): string | null {
  if (!text.trim() || text.length > MAX_INPUT_LENGTH) return null;
  try { JSON.parse(text); return text; }
  catch { return null; }
}
