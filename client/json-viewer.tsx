import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from "react";
import { Platform, Pressable, ScrollView, Text, View, type FlatList as NativeFlatList, type TextInput as NativeTextInput } from "react-native";
import { copyText, FlatList, Icon, Modal, useToast } from "@getpaseo/plugin/client/ui";
import { openExternalUrl, useTranslation, type PluginWorkspacePanelProps } from "@getpaseo/plugin/client";
import { indexJsonLines, tokenizeJsonLine, visibleJsonLines, type JsonLine } from "../shared/json-view";
import { jsonSyntaxColors } from "../shared/syntax-colors";
import { indexJsonCopyNodes, jsonNodeCopyText, jsonNodePath, type NodeCopyKind } from "../shared/json-node-copy";
import { JsonNodeMenu } from "./json-node-menu";
import { bindJsonContextMenu, bindJsonFindShortcut, bindJsonSearchKeys, focusJsonMenu, type JsonContextMenuRequest } from "./web";
import { findJsonMatches, revealJsonMatch } from "../shared/json-search";
import { jsonStringUrl } from "../shared/json-url";
import { SearchBar } from "./search-bar";
import { searchHighlightColor } from "../shared/search-highlight";
import { messages } from "./messages";
import { paneLayout } from "./pane-layout";

export type JsonViewerHandle = { expandAll(): void; collapseAll(): void; openSearch(): void; closeSearch(): void };
type Props = { text: string; theme: PluginWorkspacePanelProps["theme"]; ref?: Ref<JsonViewerHandle>; basePath?: string; onSearchOpenChange?(open: boolean): void };

export function JsonViewer({ text, theme, ref, basePath = "$", onSearchOpenChange }: Props) {
  const { t } = useTranslation(messages);
  const colors = theme.colors;
  const toast = useToast();
  const root = useRef<View>(null);
  const writing = useRef(false);
  const mounted = useRef(true);
  const copiedReset = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [menu, setMenu] = useState<JsonContextMenuRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const [copiedLine, setCopiedLine] = useState<number | null>(null);
  const copyNodes = useMemo(() => indexJsonCopyNodes(text), [text]);
  const closeMenu = useCallback(() => setMenu(null), []);
  const openMenu = useCallback((request: JsonContextMenuRequest) => {
    if (copyNodes.has(request.line)) setMenu(request);
  }, [copyNodes]);
  useEffect(() => bindJsonContextMenu(root.current, openMenu, closeMenu), [openMenu, closeMenu]);
  useEffect(() => { if (menu) focusJsonMenu(root.current); }, [menu]);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; if (copiedReset.current) clearTimeout(copiedReset.current); };
  }, []);
  async function copyNode(kind: NodeCopyKind) {
    if (!menu || writing.current) return;
    const node = copyNodes.get(menu.line);
    if (!node) return;
    writing.current = true;
    setBusy(true);
    try {
      await copyText(kind === "path" ? basePath + jsonNodePath(node).slice(1) : jsonNodeCopyText(text, node, kind));
      if (!mounted.current) return;
      setCopiedLine(menu.line);
      if (copiedReset.current) clearTimeout(copiedReset.current);
      copiedReset.current = setTimeout(() => setCopiedLine(null), 1500);
      closeMenu();
    } catch { if (mounted.current) toast.error(t("notices.copyFailed")); }
    finally { writing.current = false; if (mounted.current) setBusy(false); }
  }
  const index = useMemo(() => indexJsonLines(text), [text]);
  const [collapsed, setCollapsed] = useState<ReadonlySet<number>>(new Set());
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [jumpRevision, setJumpRevision] = useState(0);
  const [focusRevision, setFocusRevision] = useState(0);
  const searchInput = useRef<NativeTextInput>(null);
  const list = useRef<NativeFlatList<JsonLine>>(null);
  const horizontal = useRef<ScrollView>(null);
  const matches = useMemo(() => findJsonMatches(index, query), [index, query]);
  const currentMatch = Math.min(activeIndex, Math.max(0, matches.length - 1));
  const activeHit = searchOpen ? matches[currentMatch] : undefined;
  const lineMatches = useMemo(() => {
    const lines = new Map<number, typeof matches>();
    if (searchOpen) for (const hit of matches) { let items = lines.get(hit.line); if (!items) { items = []; lines.set(hit.line, items); } items.push(hit); }
    return lines;
  }, [matches, searchOpen]);
  const openSearch = useCallback(() => { setSearchOpen(true); setFocusRevision((n) => n + 1); return true; }, []);
  const closeSearch = useCallback(() => { setSearchOpen(false); root.current?.focus(); }, []);
  const navigate = useCallback((direction: number) => {
    if (!matches.length) return;
    searchInput.current?.focus();
    setActiveIndex((current) => (Math.min(current, matches.length - 1) + direction + matches.length) % matches.length);
    setJumpRevision((n) => n + 1);
  }, [matches.length]);
  useEffect(() => { setCollapsed(new Set()); }, [index]);
  useEffect(() => { onSearchOpenChange?.(searchOpen); }, [searchOpen, onSearchOpenChange]);
  useEffect(() => () => onSearchOpenChange?.(false), [onSearchOpenChange]);
  useEffect(() => { if (searchOpen) searchInput.current?.focus(); }, [searchOpen, focusRevision]);
  useEffect(() => bindJsonFindShortcut(root.current, openSearch), [openSearch]);
  useEffect(() => searchOpen ? bindJsonSearchKeys(searchInput.current, navigate, closeSearch) : undefined, [searchOpen, navigate, closeSearch]);
  useEffect(() => searchOpen && !menu ? bindJsonSearchKeys(root.current, navigate, closeSearch, false) : undefined, [searchOpen, menu, navigate, closeSearch]);
  useEffect(() => { if (activeHit) setCollapsed((current) => revealJsonMatch(index, current, activeHit.line)); }, [activeHit, index, jumpRevision]);
  useImperativeHandle(ref, () => ({
    expandAll: () => setCollapsed(new Set()),
    collapseAll: () => setCollapsed(new Set(index.folds.keys())),
    openSearch,
    closeSearch,
  }), [index, openSearch, closeSearch]);
  const rows = useMemo(() => visibleJsonLines(index, collapsed), [index, collapsed]);
  useEffect(() => {
    if (!activeHit) return;
    const row = rows.findIndex((item) => item.index === activeHit.line);
    if (row < 0) return;
    list.current?.scrollToIndex({ index: row, viewPosition: 0.4, animated: false });
    horizontal.current?.scrollTo({ x: Math.max(0, activeHit.start * 7.3 + 64 - size.width / 3), animated: false });
  }, [rows, activeHit, jumpRevision, size.width]);
  const openUrl = (url: string) => { void openExternalUrl(url).catch(() => toast.error(t("openUrlFailed"))); };
  const mono = Platform.OS === "ios" ? "Menlo" : Platform.OS === "android" ? "monospace" : "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
  const tokenColors = jsonSyntaxColors(colors.surface0, colors.foreground);
  const toggle = (line: number) => setCollapsed((previous) => {
    const next = new Set(previous);
    if (next.has(line)) next.delete(line); else next.add(line);
    return next;
  });
  const Row = Platform.OS === "web" ? View : Pressable;
  function renderLine({ item }: { item: JsonLine }) {
    return <Row nativeID={`paseo-json-node-${item.index}`} focusable
      onLongPress={Platform.OS !== "web" ? () => openMenu({ line: item.index, x: 0, y: 0 }) : undefined}
      style={{ flexDirection: "row", height: 22, alignItems: "center", cursor: "auto", backgroundColor: menu?.line === item.index ? colors.surface2 : activeHit?.line === item.index ? colors.surface1 : "transparent" }}>
      {copiedLine === item.index ? <View style={{ width: paneLayout.textInset, paddingLeft: paneLayout.lineNumberPaddingLeft, alignItems: "center" }}>
        <Icon name="Check" size={12} color={colors.foregroundMuted} />
      </View> : <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}
        style={{ width: paneLayout.textInset, paddingLeft: paneLayout.lineNumberPaddingLeft, textAlign: "center", color: colors.foregroundMuted, fontFamily: mono, fontSize: 12 }}>{item.index + 1}</Text>}
      {item.end !== undefined ? <Pressable accessibilityRole="button"
        accessibilityLabel={t(item.collapsed ? "expandNode" : "collapseNode", { line: item.index + 1 })}
        accessibilityState={{ expanded: !item.collapsed }} onPress={() => toggle(item.index)}
        style={{ width: 20, height: 22, alignItems: "center", justifyContent: "center" }}>
        <Icon name={item.collapsed ? "ChevronRight" : "ChevronDown"} size={12} color={colors.foregroundMuted} />
      </Pressable> : <View style={{ width: 20 }} />}
      <Text selectable style={{ color: colors.foreground, fontFamily: mono, fontSize: 12, lineHeight: 22 }}>
        {(() => {
          let offset = 0;
          return tokenizeJsonLine(item.text).map((token, i) => {
            const start = offset; offset += token.text.length;
            const hits = (lineMatches.get(item.index) ?? []).filter((hit) => hit.start >= start && hit.end <= offset);
            const pieces = [];
            let cursor = 0;
            for (const hit of hits) {
              if (hit.start - start > cursor) pieces.push(<Text key={"before" + cursor}>{token.text.slice(cursor, hit.start - start)}</Text>);
              pieces.push(<Text key={"hit" + hit.start} style={{ backgroundColor: searchHighlightColor(colors.accent, "#80808055", hit === activeHit ? 0.4 : 0.2),
                color: tokenColors[token.kind] }}>{token.text.slice(hit.start - start, hit.end - start)}</Text>);
              cursor = hit.end - start;
            }
            if (cursor < token.text.length) pieces.push(<Text key={"after" + cursor}>{token.text.slice(cursor)}</Text>);
            const url = token.kind === "string" ? jsonStringUrl(token.text) : undefined;
            return <Text key={i} accessibilityRole={url ? "link" : undefined} accessibilityLabel={url ? t("openUrl", { url }) : undefined}
              onPress={url ? () => openUrl(url) : undefined}
              style={{ color: tokenColors[token.kind], textDecorationLine: url ? "underline" : "none" }}>{pieces}</Text>;
          });
        })()}
        {item.collapsed ? <Text onPress={() => toggle(item.index)} style={{ color: colors.foregroundMuted }}> … {item.suffix}</Text> : null}
      </Text>
    </Row>;
  }
  const selectedNode = menu ? copyNodes.get(menu.line) : undefined;
  const menuContent = selectedNode ? <JsonNodeMenu path={basePath + jsonNodePath(selectedNode).slice(1)} theme={theme}
    busy={busy} onCopy={(kind) => { void copyNode(kind); }} /> : null;
  return <View ref={root} focusable style={{ flex: 1, minHeight: 0 }}>
    {searchOpen ? <SearchBar theme={theme} inputRef={searchInput} placeholder={t("searchPlaceholder")}
      query={query} current={currentMatch} total={matches.length}
      onChange={(value) => { setQuery(value); setActiveIndex(0); }} navigate={navigate} close={closeSearch} /> : null}
    <View style={{ flex: 1, minHeight: 0 }} onLayout={(event) => {
      const { width, height } = event.nativeEvent.layout;
      setSize((previous) => previous.width === width && previous.height === height ? previous : { width, height });
    }}>
      {size.height > 0 ? <ScrollView ref={horizontal} horizontal style={{ flex: 1 }}>
        <View style={{ width: Math.max(size.width, index.maxLength * 7.3 + 88), height: size.height }}>
          <FlatList ref={list} data={rows} keyExtractor={(item) => String(item.index)} renderItem={renderLine}
            extraData={{ theme, collapsed, menu, copiedLine, lineMatches, activeHit }} initialNumToRender={40} windowSize={7}
            getItemLayout={(_, i) => ({ length: 22, offset: i * 22 + 8, index: i })}
            contentContainerStyle={{ paddingVertical: paneLayout.contentPaddingY }} />
        </View>
      </ScrollView> : null}
    </View>
    {menu && menuContent && Platform.OS === "web" ? <View pointerEvents="box-none" style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, zIndex: 100 }}>
      <Pressable accessibilityLabel={t("closeNodeMenu")} onPress={closeMenu}
        style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0 }} />
      <View style={{ position: "absolute", width: Math.min(240, Math.max(0, size.width - 16)),
        left: Math.max(8, Math.min(menu.x, size.width - 248)), top: Math.max(8, Math.min(menu.y, size.height - 156)),
        borderRadius: 6, backgroundColor: colors.surface1, borderWidth: 1, borderColor: colors.border,
        shadowColor: colors.foreground, shadowOpacity: 0.15, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } }}>
        {menuContent}
      </View>
    </View> : null}
    {Platform.OS !== "web" ? <Modal title={t("nodeActions")} open={Boolean(menuContent)} onOpenChange={(open) => { if (!open) closeMenu(); }}>
      <Modal.Content>{menuContent}</Modal.Content>
    </Modal> : null}
  </View>;
}
