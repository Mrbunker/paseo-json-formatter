import type { PluginServerContext } from "@getpaseo/plugin/server";
import { findJsonAttachments, searchJsonAttachment } from "./shared/json-attachment";

export default function contribute(server: PluginServerContext) {
  server.handle(searchJsonAttachment, ({ query }) => findJsonAttachments(query));
  return () => {};
}
