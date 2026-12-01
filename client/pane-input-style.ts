import type { PluginWorkspacePanelProps } from "@getpaseo/plugin/client";
import { paneLayout } from "./pane-layout.ts";

export function paneInputStyle(colors: PluginWorkspacePanelProps["theme"]["colors"]) {
  return { flex: 1, minWidth: 0, fontSize: 12, height: 28, paddingHorizontal: paneLayout.inputPadding, color: colors.foreground,
    outlineWidth: 0, backgroundColor: colors.surface1, borderRadius: 4 };
}
