import type { PluginWorkspacePanelProps } from "@getpaseo/plugin/client";

export function paneInputStyle(colors: PluginWorkspacePanelProps["theme"]["colors"]) {
  return { flex: 1, minWidth: 0, fontSize: 12, height: 28, paddingHorizontal: 6, color: colors.foreground,
    outlineWidth: 0, backgroundColor: colors.surface1, borderRadius: 4 };
}
