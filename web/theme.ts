import type { PluginWorkspacePanelProps } from "@getpaseo/plugin/client";

// Default palettes from the Paseo 0.18.1 client. Keep shell and panel on the same tokens.
export const themes: Record<"light" | "dark", PluginWorkspacePanelProps["theme"]> = {
  light: { colors: {
    surface0: "#ffffff", surface1: "#fafafa", surface2: "#f4f4f5", border: "#e4e4e7",
    foreground: "#1a1a1e", foregroundMuted: "#71717a", accent: "#20744A", accentForeground: "#ffffff",
    statusSuccess: "#20744A", statusWarning: "#bf8700", statusDanger: "#b04138",
  } },
  dark: { colors: {
    surface0: "#181B1A", surface1: "#1E2120", surface2: "#272A29", border: "#252B2A",
    foreground: "#fafafa", foregroundMuted: "#A1A5A4", accent: "#20744A", accentForeground: "#ffffff",
    statusSuccess: "#20744A", statusWarning: "#d4a44a", statusDanger: "#c64f43",
  } },
};
