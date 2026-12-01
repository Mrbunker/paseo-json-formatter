import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from "react";
import { Platform, TextInput, View } from "react-native";
import { useTranslation, type PluginWorkspacePanelProps } from "@getpaseo/plugin/client";
import { findTextMatches } from "../shared/json-search";
import { bindJsonFindShortcut, bindJsonSearchKeys, bindSourceActiveLine, bindSourceHighlights, paintSourceActiveLine, revealSourceMatch, type SourceHighlightRect } from "./web";
import { SearchBar } from "./search-bar";
import { searchHighlightColor } from "../shared/search-highlight";
import { messages } from "./messages";
import { paneLayout } from "./pane-layout";

export type SourceEditorHandle = { focus(): void; openSearch(): void; closeSearch(): void };
type Props = { value: string; onChangeText(value: string): void; theme: PluginWorkspacePanelProps["theme"]; ref?: Ref<SourceEditorHandle>; onSearchOpenChange?(open: boolean): void };

export function SourceEditor({ value, onChangeText, theme, ref, onSearchOpenChange }: Props) {
  const { t } = useTranslation(messages);
  const colors = theme.colors;
  const editor = useRef<TextInput>(null);
  const search = useRef<TextInput>(null);
  const [highlightRects, setHighlightRects] = useState<SourceHighlightRect[]>([]);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [focused, setFocused] = useState(false);
  const activeLine = useRef<View>(null);
  const [caret, setCaret] = useState(0);
  const [scrollY, setScrollY] = useState(0);
  const [focusRevision, setFocusRevision] = useState(0);
  const [jumpRevision, setJumpRevision] = useState(0);
  const handledJump = useRef(0);
  const focusMatch = useRef(false);
  const searchValue = useMemo(() => Platform.OS === "web" ? value.replace(/\r\n?/g, "\n") : value, [value]);
  const matches = useMemo(() => findTextMatches(searchValue, query), [searchValue, query]);
  const current = Math.min(active, Math.max(0, matches.length - 1));
  const openSearch = useCallback(() => { focusMatch.current = false; setOpen(true); setFocusRevision((n) => n + 1); setJumpRevision((n) => n + 1); }, []);
  const closeSearch = useCallback(() => { setOpen(false); editor.current?.focus(); }, []);
  const navigate = useCallback((direction: number) => {
    if (!matches.length) return;
    if (Platform.OS === "web") search.current?.focus();
    focusMatch.current = Platform.OS !== "web";
    setActive((position) => (Math.min(position, matches.length - 1) + direction + matches.length) % matches.length);
    setJumpRevision((n) => n + 1);
  }, [matches.length]);
  useImperativeHandle(ref, () => ({ focus: () => editor.current?.focus(), openSearch, closeSearch }), [openSearch, closeSearch]);
  useEffect(() => { onSearchOpenChange?.(open); }, [open, onSearchOpenChange]);
  useEffect(() => () => onSearchOpenChange?.(false), [onSearchOpenChange]);
  useEffect(() => bindJsonFindShortcut(editor.current, () => { openSearch(); return true; }), [openSearch]);
  useEffect(() => { if (open) search.current?.focus(); }, [open, focusRevision]);
  useEffect(() => {
    if (!open) return;
    const stopSearch = bindJsonSearchKeys(search.current, navigate, closeSearch);
    const stopEditor = bindJsonSearchKeys(editor.current, navigate, closeSearch, false);
    return () => { stopSearch(); stopEditor(); };
  }, [open, navigate, closeSearch]);
  useEffect(() => {
    if (!open || jumpRevision <= handledJump.current) return;
    handledJump.current = jumpRevision;
    const match = matches[current];
    if (!match) return;
    if (Platform.OS === "web") revealSourceMatch(editor.current, match.start, match.end, focusMatch.current);
    else {
      if (focusMatch.current) editor.current?.focus();
      editor.current?.setNativeProps({ selection: match });
    }
  }, [open, jumpRevision, matches, current]);
  const changeQuery = (text: string) => {
    focusMatch.current = false; setQuery(text); setActive(0); setJumpRevision((n) => n + 1);
  };
  useEffect(() => {
    if (!open || !matches.length) { setHighlightRects([]); return; }
    return bindSourceHighlights(editor.current, matches, current, setHighlightRects);
  }, [open, matches, current]);
  useEffect(() => {
    if (Platform.OS === "web") return bindSourceActiveLine(editor.current, (line) => paintSourceActiveLine(activeLine.current, line));
  }, [value]);
  const currentLine = Platform.OS === "web" ? { y: 0, height: 20 } : !focused ? null : {
    y: paneLayout.editorPaddingY + (value.slice(0, caret).match(/\r\n|\r|\n/g)?.length ?? 0) * 20 - scrollY,
    height: 20,
  };
  const mono = Platform.OS === "ios" ? "Menlo" : Platform.OS === "android" ? "monospace" : "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
  return <View style={{ flex: 1, minHeight: 0 }}>
    {open ? <SearchBar theme={theme} inputRef={search} placeholder={t("searchSourcePlaceholder")}
      query={query} current={current} total={matches.length} onChange={changeQuery} navigate={navigate} close={closeSearch} /> : null}
    <View style={{ flex: 1, minHeight: 0, backgroundColor: colors.surface0, overflow: "hidden" }}>
      {currentLine ? <View ref={activeLine} testID="paseo-json-source-active-line" pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
        style={{ position: "absolute", top: currentLine.y, left: 0, right: 0, height: currentLine.height,
          backgroundColor: colors.surface1, zIndex: 0, ...(Platform.OS === "web" ? { display: "none" } : {}) }} /> : null}
      {Platform.OS === "web" && open && matches.length > 0 ? <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
        style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, overflow: "hidden", zIndex: 2 }}>
        {highlightRects.map((rect, i) => <View key={i} style={{ position: "absolute", left: rect.x, top: rect.y,
          width: rect.width, height: rect.height, backgroundColor: searchHighlightColor(colors.accent, "#80808055", rect.active ? 0.4 : 0.2) }} />)}
      </View> : null}
      <TextInput ref={editor} testID="paseo-json-source" accessibilityLabel={t("source")} multiline value={value} onChangeText={onChangeText}
        placeholder={t("sourcePlaceholder")} placeholderTextColor={colors.foregroundMuted} autoCapitalize="none" autoCorrect={false}
        spellCheck={false} textAlignVertical="top" onFocus={() => { if (Platform.OS !== "web") setFocused(true); }}
        onBlur={() => { if (Platform.OS !== "web") setFocused(false); }}
        onSelectionChange={(event) => { if (Platform.OS !== "web") setCaret(event.nativeEvent.selection.end); }}
        onScroll={(event) => { if (Platform.OS !== "web") setScrollY(event.nativeEvent.contentOffset.y); }}
        style={{ flex: 1, minHeight: 0, position: "relative", zIndex: 1,
          paddingLeft: paneLayout.padding, paddingRight: paneLayout.padding, paddingVertical: paneLayout.editorPaddingY,
          color: colors.foreground, backgroundColor: "transparent",
          fontFamily: mono, fontSize: 12, lineHeight: 20,
          outlineStyle: "solid", outlineColor: "transparent", outlineWidth: 0, borderWidth: 0 }} />
    </View>
  </View>;
}
