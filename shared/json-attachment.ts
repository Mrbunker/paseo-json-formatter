import { defineRpc, PluginAttachmentItemSchema, type PluginAttachmentItem } from "@getpaseo/plugin";
import { z } from "zod";
import { formatJson } from "./format-json.ts";

export const JSON_ATTACHMENT_SOURCE = "json-snapshot";
export const searchJsonAttachment = defineRpc({
  name: "json-snapshot.search",
  input: z.object({ query: z.string() }),
  output: z.object({ items: z.array(PluginAttachmentItemSchema) }),
});

/** The attachment owns an immutable copy of the complete formatted document. */
export function jsonAttachment(text: string, id = Date.now().toString(36) + Math.random().toString(36).slice(2)): PluginAttachmentItem {
  return { id, identifier: "JSON", title: "JSON", url: `paseo-json://snapshot/${id}`, resourceType: "json", text };
}

export function findJsonAttachments(query: string): { items: PluginAttachmentItem[] } {
  if (!query.trim()) return { items: [] };
  try { return { items: [jsonAttachment(formatJson(query).text)] }; }
  catch { return { items: [] }; }
}
