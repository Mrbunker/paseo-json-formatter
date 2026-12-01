import * as paneLayout from '../client/pane-layout.ts';
import * as inputStyle from '../client/pane-input-style.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
import React from 'react';
import { create, act } from 'react-test-renderer';
import * as formatter from '../shared/format-json.ts';
import * as clipboard from '../shared/clipboard-json.ts';
import * as errors from '../shared/errors.ts';
import * as tables from '../shared/json-table.ts';
import * as editHistory from '../shared/edit-history.ts';
import * as aiEdit from '../shared/ai-edit.ts';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const require = createRequire(import.meta.url);
const en = JSON.parse(readFileSync(new URL('../client/locales/en.json', import.meta.url), 'utf8'));
const t = (key) => key.split('.').reduce((value, part) => value?.[part], en) ?? key;

test('panel search buttons reflect child state, headers cover search bars, and formatting retains the viewer', async () => {
  const timers = new Map(); let timerId = 0, viewerMounts = 0, renderer; const notices = [];
  function SearchSurface({ ref, onSearchOpenChange, ...props }) {
    const [open, setOpen] = React.useState(false);
    React.useImperativeHandle(ref, () => ({ openSearch: () => setOpen(true), closeSearch: () => setOpen(false), focus() {} }), []);
    React.useEffect(() => { onSearchOpenChange(open); }, [open, onSearchOpenChange]);
    React.useEffect(() => () => onSearchOpenChange(false), [onSearchOpenChange]);
    React.useEffect(() => { if (props.text) viewerMounts++; }, []);
    return React.createElement('SearchSurface', { ...props, open, close: () => setOpen(false) });
  }
  const mocks = {
    'react-native': { Text: 'Text', View: 'View', ScrollView: 'ScrollView' },
    '@getpaseo/plugin/client': { useTranslation: () => ({ t, locale: 'en' }) },
    '@getpaseo/plugin/client/ui': { TextInput: 'TextInput', Icon: 'Icon', copyText: async () => {}, useToast: () => ({ show: (message) => notices.push(message), error: (message) => notices.push(message) }) },
    './source-editor': { SourceEditor: SearchSurface }, './json-viewer': { JsonViewer: SearchSurface },
    './json-table': { JsonTable: 'JsonTable' }, './toolbar-button': { ToolbarButton: 'ToolbarButton' },
    './pane-input-style': inputStyle, './pane-layout': paneLayout, './messages': { messages: {} }, './web': { bindJsonUndoShortcut: () => () => {}, bindJsonFindShortcut: () => () => {}, readClipboardText: async () => '' },
    '../shared/edit-history': editHistory, '../shared/ai-edit': aiEdit, '../shared/format-json': formatter, '../shared/clipboard-json': clipboard, '../shared/errors': errors, '../shared/json-table': tables,
  };
  const code = ts.transpileModule(readFileSync(new URL('../client/json-panel.tsx', import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const module = { exports: {} };
  vm.runInNewContext(code, { module, exports: module.exports, require: (id) => mocks[id] ?? require(id),
    setTimeout: (fn) => { const id = ++timerId; timers.set(id, fn); return id; }, clearTimeout: (id) => timers.delete(id) });
  await act(async () => renderer = create(React.createElement(module.exports.JsonPanel, {
    theme: { colors: {} }, layout: { compact: false }, tab: { state: { clipboardReadAttempted: true }, setState() {} },
  })));
  const button = (label) => renderer.root.findAllByType('ToolbarButton').find((node) => node.props.label === label);
  const source = () => renderer.root.findAllByType('SearchSurface').find((node) => node.props.value !== undefined);
  const result = () => renderer.root.findAllByType('SearchSurface').find((node) => node.props.text !== undefined);
  const flush = async () => act(async () => { const pending = [...timers.values()]; timers.clear(); pending.forEach((fn) => fn()); });
  await act(async () => button(en.searchSource).props.onPress());
  assert.equal(button(en.searchSource).props.selected, true);
  await act(async () => button(en.searchSource).props.onPress());
  assert.equal(button(en.searchSource).props.selected, false);
  await act(async () => source().props.onChangeText('{"a":"foo"}'));
  await flush();
  await act(async () => button(en.searchJson).props.onPress());
  assert.equal(button(en.searchJson).props.selected, true);
  const headers = renderer.root.findAllByType('View').filter((node) => node.props.style?.borderBottomWidth === 1);
  assert.equal(headers.length, 2); assert.ok(headers.every((node) => node.props.style.zIndex === 10));
  await act(async () => source().props.onChangeText('{"b":"foo"}'));
  assert.equal(result().props.open, true);
  await flush();
  assert.equal(result().props.open, true); assert.equal(viewerMounts, 1);
  assert.match(result().props.text, /"b"/);
  assert.equal(button(en.searchJson).props.selected, true);
  await act(async () => button(en.searchJson).props.onPress());
  assert.equal(button(en.searchJson).props.selected, false);
  await act(async () => button(en.askAgent).props.onPress());
  assert.equal(notices.at(-1), en.paseoOnly);
  await act(async () => source().props.onChangeText('{"items":[1,2]}'));
  await flush();
  const tableButton = button(en.tableView);
  assert.ok(tableButton);
  assert.equal(tableButton.props.tooltipSide, 'top');
  let ancestor = tableButton.parent;
  while (ancestor && ancestor.props.style?.borderTopWidth !== 1) ancestor = ancestor.parent;
  assert.ok(ancestor, 'view toggle is inside the bottom toolbar');
  assert.equal(renderer.root.findAllByType('ToolbarButton').filter((node) => ['Table2', 'ListTree'].includes(node.props.icon)).length, 1);
  await act(async () => tableButton.props.onPress());
  assert.equal(renderer.root.findAllByType('JsonTable').length, 1);
  await act(async () => button(en.treeView).props.onPress());
  assert.equal(renderer.root.findAllByType('JsonTable').length, 0);
  let resolveAsk, progress, askCalls = 0;
  const askPromise = new Promise((resolve) => resolveAsk = resolve);
  await act(async () => renderer.update(React.createElement(module.exports.JsonPanel, {
    theme: { colors: {} }, layout: { compact: false }, tab: { state: { clipboardReadAttempted: true }, setState() {} },
    onAskAgent: (text, onProgress) => { askCalls++; progress = onProgress; return askPromise; },
  })));
  await act(async () => button(en.askAgent).props.onPress());
  assert.equal(button(en.creatingAgent).props.loading, true);
  assert.equal(button(en.creatingAgent).props.text, undefined);
  await act(async () => button(en.creatingAgent).props.onPress()); assert.equal(askCalls, 1);
  await act(async () => progress('attachingJson'));
  assert.equal(button(en.attachingJson).props.text, undefined);
  await act(async () => resolveAsk());
  assert.equal(button(en.askAgent).props.loading, false);
  await act(async () => renderer.unmount());
});
