/** A JSON string containing an absolute HTTP(S) URL can be opened by the host. */
export function jsonStringUrl(raw: string): string | undefined {
  if (!raw.startsWith('"')) return undefined;
  let value: unknown;
  try { value = JSON.parse(raw); } catch { return undefined; }
  if (typeof value !== "string" || !/^https?:\/\/[^\s/<>"?#]+(?:[/?#][^\s<>"\\]*)?$/i.test(value)) return undefined;
  return value;
}
