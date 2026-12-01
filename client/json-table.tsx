import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, ScrollView, Text, View } from "react-native";
import { copyText, FlatList, Icon, Modal, useToast } from "@getpaseo/plugin/client/ui";
import { openExternalUrl, useTranslation, type PluginWorkspacePanelProps } from "@getpaseo/plugin/client";
import { clampTableColumnWidth, defaultJsonTableArray, estimateTableWidths, indexJsonTables, jsonTableCell, jsonTableModel, tableColumnWindow, type JsonTableRow } from "../shared/json-table";
import { jsonNodeCopyText, jsonNodePath, type JsonCopyNode, type NodeCopyKind } from "../shared/json-node-copy";
import { jsonSyntaxColors } from "../shared/syntax-colors";
import { jsonStringUrl } from "../shared/json-url";
import { bindJsonContextMenu, focusJsonMenu, type JsonContextMenuRequest } from "./web";
import { JsonNodeMenu } from "./json-node-menu";
import { JsonViewer } from "./json-viewer";
import { TableColumnHeader } from "./table-column-header";
import { messages } from "./messages";
import { paneLayout } from "./pane-layout";

const INDEX_WIDTH = 48;
const ROW_HEIGHT = 32;
type Props = { text: string; theme: PluginWorkspacePanelProps["theme"]; compact: boolean };

export function JsonTable({ text, theme, compact }: Props) {
  const { t } = useTranslation(messages);
  const toast = useToast();
  const colors = theme.colors;
  const palette = jsonSyntaxColors(colors.surface0, colors.foreground);
  const index = useMemo(() => indexJsonTables(text), [text]);
  const [selected, setSelected] = useState<number | null>(() => defaultJsonTableArray(index));
  const [selectedCell, setSelectedCell] = useState<number | null>(null);
  const [widthOverrides, setWidthOverrides] = useState<ReadonlyMap<string | null, number>>(new Map());
  const [pickerOpen, setPickerOpen] = useState(false);
  const [detail, setDetail] = useState<JsonCopyNode | null>(null);
  const [menu, setMenu] = useState<JsonContextMenuRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const [copiedCell, setCopiedCell] = useState<number | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [scrollX, setScrollX] = useState(0);
  const root = useRef<View>(null);
  const horizontal = useRef<ScrollView>(null);
  const writing = useRef(false);
  const arrayGeneration = useRef(0);
  const mounted = useRef(true);
  const copiedReset = useRef<ReturnType<typeof setTimeout> | null>(null);
  const array = selected === null ? undefined : index.arrays[selected];
  const model = useMemo(() => array ? jsonTableModel(index, array) : { rows: [], columns: [] }, [index, array]);
  const estimates = useMemo(() => estimateTableWidths(text, index, model), [text, index, model]);
  const widths = useMemo(() => model.columns.map((column, i) => widthOverrides.get(column.key) ?? estimates[i]), [model, widthOverrides, estimates]);
  const resizeColumn = (key: string | null, width: number) => setWidthOverrides((previous) => new Map(previous).set(key, clampTableColumnWidth(width)));
  const nodeFor = useCallback((id: number) => {
    if (id < 0) return model.rows[-id - 1]?.node;
    const row = model.rows[Math.floor(id / model.columns.length)];
    const column = model.columns[id % model.columns.length];
    return column ? row?.cells.get(column.key) : undefined;
  }, [model]);
  const closeMenu = useCallback(() => setMenu(null), []);
  const openMenu = useCallback((request: JsonContextMenuRequest) => {
    if (!writing.current && nodeFor(request.line)) { setSelectedCell(request.line); setMenu(request); }
  }, [nodeFor]);
  useEffect(() => bindJsonContextMenu(root.current, openMenu, closeMenu), [openMenu, closeMenu]);
  useEffect(() => { if (menu) focusJsonMenu(root.current); }, [menu]);
  useEffect(() => {
    horizontal.current?.scrollTo({ x: 0, animated: false }); setScrollX(0); closeMenu();
  }, [selected, closeMenu]);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; if (copiedReset.current) clearTimeout(copiedReset.current); };
  }, []);
  async function copyCell(kind: NodeCopyKind) {
    if (!menu || writing.current) return;
    const node = nodeFor(menu.line);
    if (!node) return;
    const generation = arrayGeneration.current;
    writing.current = true; setBusy(true);
    try {
      await copyText(jsonNodeCopyText(text, node, kind));
      if (!mounted.current || generation !== arrayGeneration.current) return;
      setCopiedCell(menu.line);
      if (copiedReset.current) clearTimeout(copiedReset.current);
      copiedReset.current = setTimeout(() => setCopiedCell(null), 1500);
      closeMenu();
    } catch { if (mounted.current) toast.error(t("notices.copyFailed")); }
    finally { writing.current = false; if (mounted.current) setBusy(false); }
  }
  const window = tableColumnWindow(widths, Math.max(0, scrollX - INDEX_WIDTH), size.width);
  const firstColumn = window.first;
  const visibleColumns = model.columns.slice(window.first, window.end);
  const gridWidth = Math.max(size.width, INDEX_WIDTH + window.total);
  const mono = Platform.OS === "ios" ? "Menlo" : Platform.OS === "android" ? "monospace" : "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
  const cellStyle = { height: ROW_HEIGHT, paddingHorizontal: 10, justifyContent: "center" as const,
    borderRightWidth: 1, borderRightColor: colors.border, outlineWidth: 0 };
  function renderRow({ item }: { item: JsonTableRow }) {
    const rowId = -item.index - 1;
    return <View style={{ flexDirection: "row", height: ROW_HEIGHT, borderBottomWidth: 1, borderBottomColor: colors.border }}>
      <Pressable nativeID={`paseo-json-node-${rowId}`} onPress={() => setSelectedCell(rowId)}
        onLongPress={Platform.OS !== "web" ? () => openMenu({ line: rowId, x: 0, y: 0 }) : undefined}
        accessibilityLabel={t("viewRow", { index: item.index })}
        style={{ ...cellStyle, width: INDEX_WIDTH, alignItems: "center", paddingHorizontal: 0,
          borderWidth: 1, borderColor: selectedCell === rowId ? colors.accent : "transparent", borderRightColor: colors.border }}>
        {copiedCell === rowId ? <Icon name="Check" size={12} color={colors.foregroundMuted} /> :
          <Text style={{ color: colors.foregroundMuted, fontSize: 11 }}>{item.index}</Text>}
      </Pressable>
      <View style={{ width: window.left }} />
      {visibleColumns.map((column, offset) => {
        const id = item.index * model.columns.length + firstColumn + offset;
        const node = item.cells.get(column.key);
        const cell = node ? jsonTableCell(text, node, index) : undefined;
        const url = node?.type === "string" ? jsonStringUrl(text.slice(node.start, node.end)) : undefined;
        return <Pressable key={column.key === null ? "value" : "field:" + column.key}
          nativeID={node ? `paseo-json-node-${id}` : undefined}
          onPress={() => setSelectedCell(id)}
          onLongPress={node && Platform.OS !== "web" ? () => openMenu({ line: id, x: 0, y: 0 }) : undefined}
          accessibilityRole="button" accessibilityState={{ selected: selectedCell === id }}
          accessibilityLabel={node ? t("viewCell", { path: jsonNodePath(node) }) : t("missingValue")}
          style={({ pressed }) => ({ ...cellStyle, width: widths[firstColumn + offset], flexDirection: "row", alignItems: "center", gap: 6,
            borderWidth: 1, borderColor: selectedCell === id ? colors.accent : "transparent",
            borderRightColor: selectedCell === id ? colors.accent : colors.border,
            backgroundColor: pressed || menu?.line === id ? colors.surface2 : "transparent" })}>
          <Text accessibilityRole={url ? "link" : undefined} accessibilityLabel={url ? t("openUrl", { url }) : undefined}
            onPress={url ? (event) => { event.stopPropagation(); void openExternalUrl(url).catch(() => toast.error(t("openUrlFailed"))); } : undefined}
            numberOfLines={1} style={{ flex: 1, fontFamily: mono, fontSize: 12, color: cell ? palette[cell.kind] : colors.foregroundMuted, textDecorationLine: url ? "underline" : "none", textAlign: cell?.kind === "number" ? "right" : "left" }}>{cell?.text ?? "—"}</Text>
          {copiedCell === id ? <Icon name="Check" size={12} color={colors.foregroundMuted} /> :
            url ? <Icon name="ExternalLink" size={12} color={colors.foregroundMuted} /> :
            node && (node.type === "object" || node.type === "array") ? <Pressable accessibilityRole="button"
              accessibilityLabel={t("viewDetails", { path: jsonNodePath(node) })}
              onPress={(event) => { event?.stopPropagation(); setSelectedCell(id); setDetail(node); }}
              style={{ width: 20, height: 28, alignItems: "center", justifyContent: "center", outlineWidth: 0 }}>
              <Icon name="ChevronRight" size={12} color={colors.foregroundMuted} />
            </Pressable> : null}
        </Pressable>;
      })}
    </View>;
  }
  const header = <View style={{ flexDirection: "row", height: ROW_HEIGHT, backgroundColor: colors.surface1, borderBottomWidth: 1, borderBottomColor: colors.border }}>
    <View style={{ ...cellStyle, width: INDEX_WIDTH, alignItems: "center", paddingHorizontal: 0 }}><Text style={{ color: colors.foregroundMuted, fontSize: 12 }}>#</Text></View>
    <View style={{ width: window.left }} />
    {visibleColumns.map((column, offset) => <TableColumnHeader key={column.key ?? "value"}
      label={column.key === null ? t("valueColumn") : column.label} width={widths[firstColumn + offset]}
      theme={theme} onResize={(width) => resizeColumn(column.key, width)} />)}
  </View>;
  const selectedValue = selectedCell === null ? undefined : nodeFor(selectedCell);
  const chooseArray = (i: number) => {
    arrayGeneration.current++;
    setSelected(i); setPickerOpen(false); setSelectedCell(null); setWidthOverrides(new Map()); setCopiedCell(null);
    if (copiedReset.current) clearTimeout(copiedReset.current);
  };
  const arrayList = <FlatList style={{ flex: 1 }} data={index.arrays} keyExtractor={(node) => String(node.start)}
    renderItem={({ item, index: i }) => <Pressable accessibilityRole="button" accessibilityLabel={t("openArray", { path: jsonNodePath(item) })}
      accessibilityState={{ selected: i === selected }} onPress={() => chooseArray(i)}
      style={({ pressed }) => ({ minHeight: 40, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 8,
        backgroundColor: pressed || i === selected ? colors.surface2 : colors.surface0 })}>
      <Text numberOfLines={1} style={{ flex: 1, color: colors.foreground, fontSize: 12 }}>{jsonNodePath(item)}</Text>
      <Text style={{ color: colors.foregroundMuted, fontSize: 11 }}>{t("tableRows", { count: (index.children.get(item) ?? []).length })}</Text>
      {i === selected ? <Icon name="Check" size={14} color={colors.foregroundMuted} /> : <Icon name="ChevronRight" size={14} color={colors.foregroundMuted} />}
    </Pressable>} />;
  const selectedNode = menu ? nodeFor(menu.line) : undefined;
  const menuContent = selectedNode ? <JsonNodeMenu path={jsonNodePath(selectedNode)} theme={theme} busy={busy}
    onCopy={(kind) => { void copyCell(kind); }} /> : null;
  return <View ref={root} style={{ flex: 1, minHeight: 0 }}>
    <Pressable accessibilityRole="button" accessibilityLabel={t("selectArray")} onPress={() => setPickerOpen(true)} disabled={!index.arrays.length}
      style={({ pressed }) => ({ minHeight: 36, paddingHorizontal: paneLayout.padding, flexDirection: "row", alignItems: "center", gap: paneLayout.gap,
        borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: pressed ? colors.surface2 : colors.surface0 })}>
      <Icon name="Table2" size={14} color={colors.foregroundMuted} />
      <Text numberOfLines={1} style={{ flex: 1, color: colors.foreground, fontSize: 12, paddingLeft: paneLayout.inputPadding }}>{array ? jsonNodePath(array) : t("selectArray")}</Text>
      {array ? <Text style={{ color: colors.foregroundMuted, fontSize: 11 }}>{t("tableRows", { count: model.rows.length })}</Text> : null}
      <Icon name="ChevronDown" size={12} color={colors.foregroundMuted} />
    </Pressable>
    <View style={{ flex: 1, minHeight: 0 }} onLayout={(event) => {
      const { width, height } = event.nativeEvent.layout;
      setSize((previous) => previous.width === width && previous.height === height ? previous : { width, height });
    }}>
      {!array && index.arrays.length ? <View style={{ flex: 1 }}>
        <Text style={{ color: colors.foregroundMuted, fontSize: 12, padding: 16 }}>{t("chooseArrayPrompt")}</Text>
        {arrayList}
      </View> : !model.rows.length ? <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24 }}>
        <Text style={{ color: colors.foregroundMuted, fontSize: 12 }}>{array ? t("emptyArray") : t("noArrays")}</Text>
      </View> : size.height > 0 ? <ScrollView ref={horizontal} horizontal style={{ flex: 1 }} scrollEventThrottle={16}
        onScroll={(event) => setScrollX(event.nativeEvent.contentOffset.x)}>
        <View style={{ width: gridWidth, height: size.height }}>
          <FlatList data={model.rows} renderItem={renderRow} keyExtractor={(row) => String(row.index)}
            ListHeaderComponent={header} stickyHeaderIndices={[0]} initialNumToRender={30} windowSize={7}
            extraData={{ firstColumn, theme, menu, copiedCell }}
            getItemLayout={(_, i) => ({ length: ROW_HEIGHT, offset: ROW_HEIGHT + i * ROW_HEIGHT, index: i })} />
        </View>
      </ScrollView> : null}
    </View>
    {array && model.rows.length ? <View style={{ minHeight: 28, paddingHorizontal: paneLayout.padding, flexDirection: "row", alignItems: "center", gap: paneLayout.gap,
      borderTopWidth: 1, borderTopColor: colors.border }}>
      <Text numberOfLines={1} style={{ flex: 1, fontSize: 11, color: colors.foregroundMuted }}>{selectedValue ? jsonNodePath(selectedValue) : selectedCell === null ? "" : t("missingValue")}</Text>
      {selectedValue ? <Pressable accessibilityRole="button" accessibilityLabel={t("viewDetails", { path: jsonNodePath(selectedValue) })}
        onPress={() => setDetail(selectedValue)} style={{ width: 28, height: 28, alignItems: "center", justifyContent: "center", outlineWidth: 0 }}>
        <Icon name="Maximize2" size={12} color={colors.foregroundMuted} />
      </Pressable> : null}
    </View> : null}
    {menuContent && menu && Platform.OS === "web" ? <View pointerEvents="box-none" style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, zIndex: 100 }}>
      <Pressable accessibilityLabel={t("closeNodeMenu")} onPress={closeMenu} style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0 }} />
      <View style={{ position: "absolute", width: Math.min(240, Math.max(0, size.width - 16)),
        left: Math.max(8, Math.min(menu.x, size.width - 248)), top: Math.max(8, Math.min(menu.y, size.height - 124)),
        borderRadius: 6, backgroundColor: colors.surface1, borderWidth: 1, borderColor: colors.border }}>{menuContent}</View>
    </View> : null}
    {Platform.OS !== "web" ? <Modal title={t("nodeActions")} open={Boolean(menuContent)} onOpenChange={(open) => { if (!open) closeMenu(); }}>
      <Modal.Content>{menuContent}</Modal.Content>
    </Modal> : null}
    <Modal title={t("selectArray")} open={pickerOpen} onOpenChange={setPickerOpen}>
      <Modal.Content scrollable={false} style={{ height: compact ? 360 : 400 }} contentContainerStyle={{ padding: 0 }}>
        {arrayList}
      </Modal.Content>
    </Modal>
    <Modal title={detail ? jsonNodePath(detail) : t("nodeActions")} open={Boolean(detail)} onOpenChange={(open) => { if (!open) setDetail(null); }}>
      <Modal.Content scrollable={false} style={{ height: compact ? 400 : 500 }} contentContainerStyle={{ padding: 0 }}>
        {detail ? <JsonViewer text={jsonNodeCopyText(text, detail, "json")} basePath={jsonNodePath(detail)} theme={theme} /> : null}
      </Modal.Content>
    </Modal>
  </View>;
}
