import { defineRpc, PluginAttachmentItemSchema, type PluginAttachmentItem } from "@getpaseo/plugin";
import { z } from "zod";

export const JSON_ATTACHMENT_SOURCE = "json-snapshot";
// Required by Paseo's source descriptor; the transient source has no picker or backend.
export const searchJsonAttachment = defineRpc({
  name: "json-snapshot.search",
  input: z.object({ query: z.string() }),
  output: z.object({ items: z.array(PluginAttachmentItemSchema) }),
});

/** The attachment owns an immutable copy of the complete formatted document. */
export function jsonAttachment(text: string, id = Date.now().toString(36) + Math.random().toString(36).slice(2)): PluginAttachmentItem {
  return { id, identifier: "JSON", title: "JSON", url: `paseo-json://snapshot/${id}`, resourceType: "json", text };
}
