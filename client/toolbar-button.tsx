import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Text, View, type ColorValue } from "react-native";
import { isKeyboardFocus } from "./web";
import { Icon } from "@getpaseo/plugin/client/ui";
import type { PluginWorkspacePanelProps } from "@getpaseo/plugin/client";
import { paneLayout } from "./pane-layout";

type ToolbarButtonProps = {
  label: string;
  icon: string;
  onPress(): void;
  theme: PluginWorkspacePanelProps["theme"];
  compact: boolean;
  text?: string;
  disabled?: boolean;
  loading?: boolean;
  selected?: boolean;
  tooltipSide?: "top" | "bottom";
  tooltipAlign?: "left" | "right";
};

/** Matches Paseo's small pane controls using public plugin primitives and theme tokens. */
export function ToolbarButton({ label, icon, onPress, theme, compact, text, disabled: explicitlyDisabled, loading = false, selected, tooltipSide = "bottom", tooltipAlign = "right" }: ToolbarButtonProps) {
  const disabled = explicitlyDisabled || loading;
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (disabled) { setHovered(false); setFocused(false); }
  }, [disabled]);
  const colors = theme.colors;
  const foreground: ColorValue = selected ? (colors.accent ?? colors.foreground) :
    hovered || focused ? colors.foreground : colors.foregroundMuted;
  const showTooltip = (!text || selected !== undefined) && (hovered || focused);
  return <View style={{ position: "relative", zIndex: showTooltip ? 20 : 0 }}>
    <Pressable accessibilityRole="button" accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled), busy: loading, ...(selected === undefined ? {} : { selected }) }}
      disabled={disabled} onPress={onPress}
      onHoverIn={() => { if (!disabled) setHovered(true); }} onHoverOut={() => setHovered(false)}
      onFocus={(event) => setFocused(isKeyboardFocus(event.currentTarget))} onBlur={() => setFocused(false)}
      hitSlop={compact ? 4 : 0}
      style={({ pressed }) => ({
        minHeight: paneLayout.buttonSize, minWidth: paneLayout.buttonSize,
        paddingHorizontal: text ? 10 : 0, borderRadius: 6, borderWidth: 1, outlineWidth: 0,
        borderColor: !disabled && focused ? (colors.accent ?? colors.foreground) : "transparent",
        backgroundColor: !disabled && (pressed || hovered || selected) ? colors.surface2 : "transparent",
        flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
        opacity: loading ? 1 : disabled ? 0.45 : pressed ? 0.85 : 1,
      })}>
      {loading ? <ActivityIndicator size={paneLayout.iconSize} color={colors.accent ?? colors.foreground} /> : <Icon name={icon} size={paneLayout.iconSize} color={foreground} />}
      {text ? <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: "500", color: foreground }}>{text}</Text> : null}
    </Pressable>
    {showTooltip ? <View pointerEvents="none" style={{ position: "absolute",
      ...(tooltipSide === "top" ? { bottom: paneLayout.buttonSize + 6 } : { top: paneLayout.buttonSize + 6 }),
      ...(tooltipAlign === "left" ? { left: 0 } : { right: 0 }),
      width: 240, alignItems: tooltipAlign === "left" ? "flex-start" : "flex-end" }}>
      <View style={{ maxWidth: 240, borderRadius: 6, paddingHorizontal: 10, paddingVertical: 8,
        backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.border }}>
        <Text style={{ color: colors.foreground, fontSize: 12, lineHeight: 18 }}>{label}</Text>
      </View>
    </View> : null}
  </View>;
}
