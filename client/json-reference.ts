import type { PluginClientContext, PluginComposer } from "@getpaseo/plugin/client";
import type { PluginAttachmentItem } from "@getpaseo/plugin";
import { JSON_ATTACHMENT_SOURCE, searchJsonAttachment } from "../shared/json-attachment";
import { messages } from "./messages";

/** Paseo validates the source when adding, then stores its identity in the snapshot. */
export function addJsonReference(client: PluginClientContext, composer: PluginComposer, item: PluginAttachmentItem): void {
  const title = messages.message("jsonAttachment");
  const remove = client.addAttachmentSource({
    id: JSON_ATTACHMENT_SOURCE, icon: "Braces", title, pickerTitle: title,
    searchPlaceholder: title, search: searchJsonAttachment,
  });
  // No async work here: the source never stays registered in the attachment menu.
  try { composer.addAttachment({ sourceId: JSON_ATTACHMENT_SOURCE, item }); }
  finally { remove(); }
}
