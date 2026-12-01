import type { PluginClientContext, PluginComposer, PluginWorkspacePanelProps } from "@getpaseo/plugin/client";
import type { PluginAttachmentItem } from "@getpaseo/plugin";
import { messages } from "./client/messages";
import { PaseoJsonPanel } from "./client/paseo-panel";
import { addJsonReference } from "./client/json-reference";

export default function contribute(client: PluginClientContext) {
  const attachJson = (composer: PluginComposer, item: PluginAttachmentItem) => addJsonReference(client, composer, item);
  function Panel(props: PluginWorkspacePanelProps) {
    return <PaseoJsonPanel {...props} attachJson={attachJson} />;
  }
  const remove = client.addWorkspacePanel({
    id: "json-viewer",
    title: messages.message("title"),
    icon: "Braces",
    locations: ["workspace"],
    Component: Panel,
  });
  const removeAction = client.addCommandCenterItem({
    id: "open-json-viewer",
    title: messages.message("openJsonFormatter"),
    icon: "Braces",
    keywords: ["json", "formatter", "format", "clipboard", "JSON 格式化", "剪贴板"],
    context: "workspace",
    onSelect({ openPanel }) { openPanel("json-viewer"); },
  });
  return () => { removeAction(); remove(); };
}
