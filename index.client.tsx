import type { PluginClientContext } from "@getpaseo/plugin/client";
import { messages } from "./client/messages";
import { PaseoJsonPanel } from "./client/paseo-panel";
import { JSON_ATTACHMENT_SOURCE, searchJsonAttachment } from "./shared/json-attachment";

export default function contribute(client: PluginClientContext) {
  const removeAttachment = client.addAttachmentSource({ id: JSON_ATTACHMENT_SOURCE, icon: "Braces",
    title: messages.message("jsonAttachment"), pickerTitle: messages.message("jsonAttachment"),
    searchPlaceholder: messages.message("jsonAttachmentPlaceholder"), search: searchJsonAttachment });
  const remove = client.addWorkspacePanel({
    id: "json-viewer",
    title: messages.message("title"),
    icon: "Braces",
    locations: ["workspace"],
    Component: PaseoJsonPanel,
  });
  return () => { remove(); removeAttachment(); };
}
