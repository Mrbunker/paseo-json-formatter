import type { PluginClientContext } from "@getpaseo/plugin/client";
import { messages } from "./client/messages";
import { JsonPanel } from "./client/json-panel";

export default function contribute(client: PluginClientContext) {
  const remove = client.addWorkspacePanel({
    id: "json-viewer",
    title: messages.message("title"),
    icon: "Braces",
    locations: ["workspace"],
    Component: JsonPanel,
  });
  return () => remove();
}
