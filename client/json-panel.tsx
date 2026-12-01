import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useTranslation, type PluginWorkspacePanelProps } from "@getpaseo/plugin/client";
import { copyText, Icon, TextInput, useToast } from "@getpaseo/plugin/client/ui";
import { SourceEditor, type SourceEditorHandle } from "./source-editor";
import { JsonTable } from "./json-table";
import { hasJsonArray } from "../shared/json-table";
import { JsonViewer, type JsonViewerHandle } from "./json-viewer";
import { ToolbarButton } from "./toolbar-button";
import { clipboardJson } from "../shared/clipboard-json";
import { formatJson, type FormatResult } from "../shared/format-json";
import { messages } from "./messages";
import { EditHistory } from "../shared/edit-history";
import { validateAiJson } from "../shared/ai-edit";
import { paneInputStyle } from "./pane-input-style";
import { paneButtonGroupStyle, paneLayout } from "./pane-layout";
import { toFormatterError, type FormatterError } from "../shared/errors";
import { bindJsonFindShortcut, bindJsonUndoShortcut, readClipboardText } from "./web";


export type AskAgentStage = "creatingAgent" | "attachingJson" | "openingAgent";

export function JsonPanel({ theme, layout, tab, onAskAgent, onAiEdit, initialSource = "" }: PluginWorkspacePanelProps & {
  onAskAgent?(text: string, onProgress?: (stage: AskAgentStage) => void): Promise<void>;
  onAiEdit?(text: string, instruction: string, signal: AbortSignal): Promise<string>;
  initialSource?: string;
}) {
  const { t, locale } = useTranslation(messages);
  const colors = theme.colors;
  const toast = useToast();
  const [source, setSource] = useState(initialSource);
  const sourceText = useRef(initialSource);
  const history = useRef(new EditHistory());
  const [hasAiUndo, setHasAiUndo] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [instruction, setInstruction] = useState("");
  const [aiEditing, setAiEditing] = useState(false);
  const aiRequest = useRef<AbortController | null>(null);
  const [sourceSearchOpen, setSourceSearchOpen] = useState(false);
  const [resultSearchOpen, setResultSearchOpen] = useState(false);
  const [parseScalars, setParseScalars] = useState(false);
  const [indent, setIndent] = useState<2 | 4>(2);
  const [result, setResult] = useState<FormatResult | null>(null);
  const root = useRef<View>(null);
  const [findRequest, setFindRequest] = useState(0);
  const handledFindRequest = useRef(0);
  const [viewMode, setViewMode] = useState<"tree" | "table">("tree");
  const arraysAvailable = useMemo(() => result ? hasJsonArray(result.value) : false, [result]);
  const showTable = viewMode === "table" && arraysAvailable;
  const [error, setError] = useState<FormatterError | null>(null);
  const [reading, setReading] = useState(false);
  const [pending, setPending] = useState(false);
  const [copied, setCopied] = useState(false);
  const [asking, setAsking] = useState(false);
  const [askStage, setAskStage] = useState<AskAgentStage>("creatingAgent");
  const askingRef = useRef(false);
  const copying = useRef(false);
  const copiedReset = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resultGeneration = useRef(0);
  const input = useRef<SourceEditorHandle>(null);
  const sourcePane = useRef<View>(null);
  const requestSourceSearch = useCallback(() => { input.current?.openSearch(); return true; }, []);
  useEffect(() => bindJsonFindShortcut(sourcePane.current, requestSourceSearch), [requestSourceSearch]);
  const viewer = useRef<JsonViewerHandle>(null);
  const requestSearch = useCallback(() => {
    if (!result) return false;
    setViewMode("tree"); setFindRequest((n) => n + 1);
    return true;
  }, [result]);
  useEffect(() => bindJsonFindShortcut(root.current, requestSearch), [requestSearch]);
  useEffect(() => {
    if (findRequest > handledFindRequest.current && result && !showTable) {
      viewer.current?.openSearch(); handledFindRequest.current = findRequest;
    }
  }, [findRequest, result, showTable]);
  const mounted = useRef(true);
  const sourceVersion = useRef(0);
  const initialClipboardRead = useRef<Promise<string> | null>(null);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      aiRequest.current?.abort();
      if (copiedReset.current) clearTimeout(copiedReset.current);
    };
  }, []);
  const updateSource = (text: string, kind = "typing") => {
    history.current.push(sourceText.current, text, kind);
    sourceText.current = text;
    sourceVersion.current++;
    setSource(text);
    setHasAiUndo(history.current.hasAiEdit);
  };
  const undo = useCallback(() => {
    const text = history.current.undo(sourceText.current);
    if (text === undefined) return false;
    sourceText.current = text;
    sourceVersion.current++;
    setSource(text);
    setHasAiUndo(history.current.hasAiEdit);
    return true;
  }, []);
  const redo = useCallback(() => {
    const text = history.current.redo(sourceText.current);
    if (text === undefined) return false;
    sourceText.current = text;
    sourceVersion.current++;
    setSource(text);
    setHasAiUndo(history.current.hasAiEdit);
    return true;
  }, []);
  useEffect(() => bindJsonUndoShortcut(root.current, undo, redo), [undo, redo]);
  useEffect(() => {
    const saved = tab.state;
    // Only a new tab reads automatically. Persist metadata, never clipboard content.
    if (saved && typeof saved === "object" && "clipboardReadAttempted" in saved && saved.clipboardReadAttempted === true) return;
    tab.setState({ clipboardReadAttempted: true });
    const version = sourceVersion.current;
    let active = true;
    setReading(true);
    // Share the request across React's development effect replay.
    const request = initialClipboardRead.current ??= readClipboardText();
    void request.then((text) => {
      if (!active || !mounted.current || sourceVersion.current !== version) return;
      const json = clipboardJson(text);
      if (json !== null) updateSource(json, "import");
    }).catch(() => {
      // Automatic reads are optional; manual Paste remains available if denied.
    }).finally(() => {
      if (active && mounted.current) setReading(false);
    });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    resultGeneration.current++;
    setCopied(false);
    if (copiedReset.current) clearTimeout(copiedReset.current);
    setError(null);
    if (!source.trim()) { setResult(null); setPending(false); return; }
    setPending(true);
    const timer = setTimeout(() => {
      try { setResult(formatJson(source, { parseScalars, indent })); }
      catch (cause) { setResult(null); setError(toFormatterError(cause)); }
      finally { setPending(false); }
    }, 250);
    return () => clearTimeout(timer);
  }, [source, parseScalars, indent]);

  async function paste() {
    const version = sourceVersion.current;
    setReading(true);
    try {
      const text = await readClipboardText();
      if (!mounted.current || sourceVersion.current !== version) return;
      if (!text.trim()) { toast.show(t("notices.clipboardEmpty"), { variant: "info" }); return; }
      updateSource(text, "import");
    } catch (cause) {
      if (mounted.current && sourceVersion.current === version) {
        toast.error(errorText(toFormatterError(cause)));
        input.current?.focus();
      }
    } finally { if (mounted.current) setReading(false); }
  }
  async function copy() {
    if (!result || copying.current) return;
    const generation = resultGeneration.current;
    copying.current = true;
    try {
      await copyText(result.text);
      if (!mounted.current || generation !== resultGeneration.current) return;
      setCopied(true);
      if (copiedReset.current) clearTimeout(copiedReset.current);
      copiedReset.current = setTimeout(() => setCopied(false), 1500);
    } catch {
      if (mounted.current) toast.error(t("notices.copyFailed"));
    } finally { copying.current = false; }
  }
  async function askAgent() {
    if (!onAskAgent) { toast.show(t("paseoOnly"), { variant: "info" }); return; }
    if (!result || pending || askingRef.current) return;
    askingRef.current = true;
    setAskStage("creatingAgent");
    setAsking(true);
    try { await onAskAgent(result.text, (stage) => { if (mounted.current) setAskStage(stage); }); }
    catch (cause) { if (mounted.current) toast.error(cause instanceof Error ? cause.message : t("askAgentFailed")); }
    finally { askingRef.current = false; if (mounted.current) setAsking(false); }
  }
  function openAiEdit() {
    if (!onAiEdit) { toast.show(t("aiPaseoOnly"), { variant: "info" }); return; }
    setAiOpen((open) => !open);
  }
  async function aiEdit() {
    if (!onAiEdit || !instruction.trim() || !result || pending || aiRequest.current) return;
    const controller = new AbortController();
    aiRequest.current = controller;
    const version = sourceVersion.current;
    setAiEditing(true);
    try {
      const reply = await onAiEdit(result.text, instruction.trim(), controller.signal);
      if (!mounted.current || controller.signal.aborted) return;
      if (sourceVersion.current !== version) { toast.show(t("aiSourceChanged"), { variant: "info" }); return; }
      const edited = validateAiJson(reply);
      if (edited === sourceText.current) { toast.show(t("aiNoChanges"), { variant: "info" }); return; }
      updateSource(edited, "ai");
      setInstruction("");
    } catch (cause) {
      if (mounted.current && !controller.signal.aborted) {
        const key = cause instanceof Error ? cause.message : "";
        toast.error(t(key === "aiNoModel" || key === "aiInvalidResult" || key === "aiTimeout" ? key : "aiEditFailed"));
      }
    } finally {
      if (aiRequest.current === controller) {
        aiRequest.current = null;
        if (mounted.current) setAiEditing(false);
      }
    }
  }
  const errorText = (error: FormatterError) => t(`errors.${error.code}`, { detail: error.detail });
  const buttonProps = { theme, compact: layout.compact };
  const headerStyle = {
    height: paneLayout.toolbarHeight, flexShrink: 0 as const,
    paddingHorizontal: paneLayout.padding, flexDirection: "row" as const, alignItems: "center" as const,
    borderBottomWidth: 1, borderBottomColor: colors.border, gap: 8,
  };
  const metadataStyle = { color: colors.foregroundMuted, fontSize: 12 };
  const headingStyle = { color: colors.foreground, fontSize: 12, fontWeight: "500" as const, flex: 1, minWidth: 0 };
  const editors = <View style={{ flex: 1, minHeight: 0, flexDirection: layout.compact ? "column" : "row" }}>
    <View ref={sourcePane} style={{ flex: layout.compact ? undefined : 1, height: layout.compact ? 320 : undefined, minWidth: 0 }}>
      <View style={{ ...headerStyle, zIndex: 10 }}>
        <Icon name="FileJson" size={paneLayout.iconSize} color={colors.foreground} />
        <Text numberOfLines={1} style={headingStyle}>{t("source")}</Text>
        <View style={paneButtonGroupStyle}>
          <ToolbarButton {...buttonProps} icon="Sparkles" label={t("aiEdit")}
            selected={aiOpen} onPress={openAiEdit} />
          <ToolbarButton {...buttonProps} icon="Search" label={t("searchSource")} selected={sourceSearchOpen}
            onPress={() => { if (sourceSearchOpen) input.current?.closeSearch(); else requestSourceSearch(); }} />
          <ToolbarButton {...buttonProps} icon="ClipboardPaste" label={reading ? t("reading") : t("pasteClipboard")}
            onPress={() => { void paste(); }} disabled={reading} />
          <ToolbarButton {...buttonProps} icon="Trash2" label={t("clear")}
            onPress={() => updateSource("", "clear")} disabled={!source} />
        </View>
      </View>
      {aiOpen ? <View testID="paseo-json-ai-card" style={{ minHeight: paneLayout.toolbarHeight, paddingHorizontal: paneLayout.padding, flexDirection: "row", alignItems: "center", gap: paneLayout.gap,
        borderBottomWidth: 1, borderBottomColor: colors.border, zIndex: 4 }}>
          <Icon name="Sparkles" size={paneLayout.iconSize} color={colors.foregroundMuted} />
          <TextInput accessibilityLabel={t("aiInstruction")} placeholder={t("aiInstruction")}
            autoFocus value={instruction} onChangeText={setInstruction} editable={!aiEditing} maxLength={10000}
            autoCapitalize="none" autoCorrect={false} returnKeyType="send" onSubmitEditing={() => { void aiEdit(); }}
            placeholderTextColor={colors.foregroundMuted} style={paneInputStyle(colors)} />
          <View style={paneButtonGroupStyle}>
            <ToolbarButton {...buttonProps} icon="SendHorizontal" label={t(aiEditing ? "aiEditing" : "applyAiEdit")}
              loading={aiEditing} disabled={!instruction.trim() || !result || pending} onPress={() => { void aiEdit(); }} />
            <ToolbarButton {...buttonProps} icon="Undo2" label={t("undoEdit")} disabled={aiEditing || !hasAiUndo}
              onPress={() => { undo(); input.current?.focus(); }} />
            <ToolbarButton {...buttonProps} icon="X" label={t(aiEditing ? "cancelAiEdit" : "closeAiEdit")}
              onPress={() => { aiRequest.current?.abort(); aiRequest.current = null; setAiEditing(false); setAiOpen(false); }} />
          </View>
      </View> : null}
      <SourceEditor ref={input} value={source} onChangeText={(text) => updateSource(text)} theme={theme} onSearchOpenChange={setSourceSearchOpen} />
    </View>
    <View style={layout.compact ? { height: 1, backgroundColor: colors.border } : { width: 1, backgroundColor: colors.border }} />
    <View style={{ flex: layout.compact ? undefined : 1, height: layout.compact ? 320 : undefined, minWidth: 0 }}>
      <View style={{ ...headerStyle, zIndex: 10 }}>
        <Icon name="Braces" size={paneLayout.iconSize} color={colors.foreground} />
        <Text numberOfLines={1} style={headingStyle}>{t("result")}</Text>
        <View style={paneButtonGroupStyle}>
          <ToolbarButton {...buttonProps} icon="MessageSquarePlus"
            loading={asking} label={t(asking ? askStage : "askAgent")} disabled={Boolean(onAskAgent) && (!result || pending || asking)}
            onPress={() => { void askAgent(); }} />
          <ToolbarButton {...buttonProps} icon="Search" label={t("searchJson")} selected={resultSearchOpen && !showTable} disabled={!result || pending}
            onPress={() => { if (resultSearchOpen && !showTable) viewer.current?.closeSearch(); else requestSearch(); }} />
          {!showTable ? <>
            <ToolbarButton {...buttonProps} icon="UnfoldVertical" label={t("expandAll")}
              disabled={!result || pending} onPress={() => viewer.current?.expandAll()} />
            <ToolbarButton {...buttonProps} icon="FoldVertical" label={t("collapseAll")}
              disabled={!result || pending} onPress={() => viewer.current?.collapseAll()} />
          </> : null}
          <ToolbarButton {...buttonProps} icon={copied ? "Check" : "Copy"} label={t(copied ? "notices.copied" : "copyResult")}
            onPress={() => { void copy(); }} disabled={!result || pending} />
        </View>
      </View>
      {error ? <ScrollView contentContainerStyle={{ padding: paneLayout.padding, gap: paneLayout.gap }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Icon name="CircleAlert" size={14} color={colors.statusDanger ?? colors.foreground} />
          <Text style={{ color: colors.statusDanger, fontSize: 12, fontWeight: "500", paddingLeft: paneLayout.inputPadding }}>{t("invalid")}</Text>
        </View>
        <Text accessibilityRole="alert" selectable style={{ color: colors.foregroundMuted, fontSize: 12, lineHeight: 20,
          paddingLeft: paneLayout.textInset - paneLayout.padding }}>{errorText(error)}</Text>
      </ScrollView> : result ?
        showTable ? <JsonTable key={result.text} text={result.text} theme={theme} compact={layout.compact} /> :
          <JsonViewer ref={viewer} text={result.text} theme={theme} onSearchOpenChange={setResultSearchOpen} /> :
        <View accessibilityLiveRegion="polite" style={{ flex: 1, justifyContent: "center", alignItems: "center", padding: 24, gap: 10 }}>
          <Icon name="Braces" size={28} color={colors.foregroundMuted} />
          <Text style={{ color: colors.foregroundMuted, fontSize: 13 }}>{pending ? t("formatting") : t("resultPlaceholder")}</Text>
          {!pending ? <Text style={{ color: colors.foregroundMuted, fontSize: 12, lineHeight: 18, textAlign: "center", maxWidth: 300 }}>{t("emptyDescription")}</Text> : null}
        </View>}
    </View>
  </View>;
  return <View ref={root} accessibilityLanguage={locale} style={{ flex: 1, minHeight: 0, backgroundColor: colors.surface0 }}>
    {layout.compact ? <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled">{editors}</ScrollView> : editors}
    <View style={{ height: layout.compact ? 44 : 36, flexShrink: 0, paddingHorizontal: paneLayout.padding, flexDirection: "row",
      alignItems: "center", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: colors.border, zIndex: 10 }}>
      <Text style={{ ...metadataStyle, fontSize: 11 }}>{t("characters", { count: source.length })}</Text>
      <View style={paneButtonGroupStyle}>
        <ToolbarButton {...buttonProps} tooltipSide="top" icon={indent === 2 ? "IndentIncrease" : "IndentDecrease"}
          label={t("toggleIndent", { current: indent, next: indent === 2 ? 4 : 2 })}
          text={String(indent)}
          selected={indent === 4} onPress={() => setIndent(indent === 2 ? 4 : 2)} />
        <ToolbarButton {...buttonProps} tooltipSide="top" icon="Binary"
          label={t(parseScalars ? "disableScalars" : "enableScalars")}
          selected={parseScalars} onPress={() => setParseScalars(!parseScalars)} />
        <ToolbarButton {...buttonProps} tooltipSide="top" icon={showTable ? "ListTree" : "Table2"}
          label={showTable ? t("treeView") : arraysAvailable ? t("tableView") : t("noArrays")}
          selected={showTable} disabled={!arraysAvailable || pending}
          onPress={() => setViewMode(showTable ? "tree" : "table")} />
      </View>
    </View>
  </View>;
}
