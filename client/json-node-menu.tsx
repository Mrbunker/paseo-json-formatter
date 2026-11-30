import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useTranslation, type PluginWorkspacePanelProps } from "@getpaseo/plugin/client";
import type { NodeCopyKind } from "../shared/json-node-copy";
import { messages } from "./messages";

type Props = { path: string; theme: PluginWorkspacePanelProps["theme"]; onCopy(kind: NodeCopyKind): void; busy: boolean };

function MenuAction({ kind, label, icon, theme, onCopy, busy }: Omit<Props, "path"> & { kind: NodeCopyKind; label: string; icon: string }) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const colors = theme.colors;
  return <Pressable nativeID={`paseo-json-copy-${kind}`} accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => onCopy(kind)}
    onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)}
    onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
    style={({ pressed }) => ({ minHeight: 32, flexDirection: "row", alignItems: "center", gap: 8,
      paddingHorizontal: 8, paddingVertical: 8, borderRadius: 4, borderWidth: 1, outlineWidth: 0,
      borderColor: focused ? colors.accent : "transparent",
      backgroundColor: pressed || hovered || focused ? colors.surface2 : "transparent", opacity: busy ? 0.5 : 1 })}>
    <Icon name={icon} size={14} color={colors.foregroundMuted} />
    <Text style={{ color: colors.foreground, fontSize: 12 }}>{label}</Text>
  </Pressable>;
}

export function JsonNodeMenu({ path, theme, onCopy, busy }: Props) {
  const { t } = useTranslation(messages);
  return <View style={{ padding: 4 }}>
    <Text numberOfLines={1} style={{ fontSize: 11, color: theme.colors.foregroundMuted, paddingHorizontal: 8, paddingVertical: 8 }}>{path}</Text>
    {([
      { kind: "path", label: "copyPath", icon: "Route" },
      { kind: "value", label: "copyValue", icon: "Clipboard" },
      { kind: "json", label: "copyNodeJson", icon: "Braces" },
    ] as const).map(({ kind, label, icon }) => <MenuAction key={kind} kind={kind} label={t(label)} icon={icon}
      theme={theme} onCopy={onCopy} busy={busy} />)}
  </View>;
}
