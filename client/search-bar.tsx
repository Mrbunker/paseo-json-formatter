import type { Ref } from "react";
import { Platform, Text, View, type TextInput as NativeTextInput } from "react-native";
import { Icon, TextInput } from "@getpaseo/plugin/client/ui";
import { useTranslation, type PluginWorkspacePanelProps } from "@getpaseo/plugin/client";
import { ToolbarButton } from "./toolbar-button";
import { messages } from "./messages";
import { paneInputStyle } from "./pane-input-style";
import { paneButtonGroupStyle, paneLayout } from "./pane-layout";

export function SearchBar({ theme, inputRef, placeholder, query, current, total, onChange, navigate, close }: {
  theme: PluginWorkspacePanelProps["theme"]; inputRef: Ref<NativeTextInput>; placeholder: string;
  query: string; current: number; total: number; onChange(value: string): void; navigate(direction: number): void; close(): void;
}) {
  const { t } = useTranslation(messages);
  const colors = theme.colors;
  return <View style={{ minHeight: paneLayout.toolbarHeight, paddingHorizontal: paneLayout.padding, flexDirection: "row", alignItems: "center", gap: paneLayout.gap,
    borderBottomWidth: 1, borderBottomColor: colors.border, zIndex: 3 }}>
    <Icon name="Search" size={paneLayout.iconSize} color={colors.foregroundMuted} />
    <TextInput ref={inputRef} accessibilityLabel={placeholder} placeholder={placeholder}
      placeholderTextColor={colors.foregroundMuted} value={query} onChangeText={onChange}
      autoCapitalize="none" autoCorrect={false} selectTextOnFocus returnKeyType="search"
      onSubmitEditing={Platform.OS !== "web" ? () => navigate(1) : undefined}
      style={paneInputStyle(colors)} />
    <Text accessibilityLiveRegion="polite" style={{ color: colors.foregroundMuted, fontSize: 11 }}>{query && !total ? t("noMatches") :
      t("searchCount", { current: total ? current + 1 : 0, total })}</Text>
    <View style={paneButtonGroupStyle}>
      <ToolbarButton theme={theme} compact={false} icon="ChevronUp" label={t("previousMatch")} disabled={!total} onPress={() => navigate(-1)} />
      <ToolbarButton theme={theme} compact={false} icon="ChevronDown" label={t("nextMatch")} disabled={!total} onPress={() => navigate(1)} />
      <ToolbarButton theme={theme} compact={false} icon="X" label={t("closeSearch")} onPress={close} />
    </View>
  </View>;
}
