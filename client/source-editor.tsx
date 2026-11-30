import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from "react";
import { Platform, Text, TextInput, View } from "react-native";
import { useTranslation, type PluginWorkspacePanelProps } from "@getpaseo/plugin/client";
import { findTextMatches } from "../shared/json-search";
import { bindJsonFindShortcut, bindJsonSearchKeys, bindSourceHighlights, revealSourceMatch } from "./web";
import { SearchBar } from "./search-bar";
import { searchHighlightColor } from "../shared/search-highlight";
import { messages } from "./messages";

export type SourceEditorHandle = { focus(): void; openSearch(): void };
type Props = { value: string; onChangeText(value: string): void; theme: PluginWorkspacePanelProps["theme"]; ref?: Ref<SourceEditorHandle>; onSearchOpenChange?(open: boolean): void };

export function SourceEditor({ value, onChangeText, theme, ref, onSearchOpenChange }: Props) {
  const { t } = useTranslation(messages);
  const colors = theme.colors;
  const editor = useRef<TextInput>(null);
  const search = useRef<TextInput>(null);
  const highlights = useRef<Text>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [focused, setFocused] = useState(false);
  const [focusRevision, setFocusRevision] = useState(0);
  const [jumpRevision, setJumpRevision] = useState(0);
  const handledJump = useRef(0);
  const focusMatch = useRef(false);
  const matches = useMemo(() => findTextMatches(value, query), [value, query]);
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
  useImperativeHandle(ref, () => ({ focus: () => editor.current?.focus(), openSearch }), [openSearch]);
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
  useEffect(() => bindSourceHighlights(editor.current, highlights.current), [open, query, value]);
  const mono = Platform.OS === "ios" ? "Menlo" : Platform.OS === "android" ? "monospace" : "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
  return <View style={{ flex: 1, minHeight: 0 }}>
    {open ? <SearchBar theme={theme} inputRef={search} placeholder={t("searchSourcePlaceholder")}
      query={query} current={current} total={matches.length} onChange={changeQuery} navigate={navigate} close={closeSearch} /> : null}
    <View style={{ flex: 1, minHeight: 0, backgroundColor: colors.surface0 }}>
      {Platform.OS === "web" && open && matches.length > 0 ? <View pointerEvents="none" aria-hidden style={{ position: "absolute", top: 1, left: 1, right: 1, bottom: 1, overflow: "hidden" }}>
        <Text ref={highlights} style={{ color: "transparent", fontFamily: mono, fontSize: 12, lineHeight: 20 }}>
          {(() => {
            let offset = 0;
            const pieces = [];
            matches.forEach((match, i) => {
              if (match.start > offset) pieces.push(<Text key={"text" + offset}>{value.slice(offset, match.start)}</Text>);
              pieces.push(<Text key={"hit" + match.start} style={{ backgroundColor: i === current ? searchHighlightColor(colors.accent, colors.surface2) : colors.surface2 }}>{value.slice(match.start, match.end)}</Text>);
              offset = match.end;
            });
            pieces.push(<Text key="tail">{value.slice(offset) + "\n"}</Text>);
            return pieces;
          })()}
        </Text>
      </View> : null}
      <TextInput ref={editor} accessibilityLabel={t("source")} multiline value={value} onChangeText={onChangeText}
        placeholder={t("sourcePlaceholder")} placeholderTextColor={colors.foregroundMuted} autoCapitalize="none" autoCorrect={false}
        spellCheck={false} textAlignVertical="top" onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        style={{ flex: 1, minHeight: 0, paddingHorizontal: 16, paddingVertical: 12, color: colors.foreground, backgroundColor: "transparent",
          fontFamily: mono, fontSize: 12, lineHeight: 20, outlineWidth: 0, borderWidth: 1, borderColor: focused ? colors.accent : "transparent" }} />
    </View>
  </View>;
}
