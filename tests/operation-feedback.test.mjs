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
const t = (key, values = {}) => (key.split('.').reduce((value, part) => value?.[part], en) ?? key)
  .replace(/{{([^},]+)(?:, number)?}}/g, (_, name) => String(values[name]));
const code = ts.transpileModule(readFileSync(new URL('../client/json-panel.tsx', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020 },
}).outputText;
async function mount({ clipboardValue = '', clipboardError, copyError, initialSource = '{"keep":true}', automatic = false, onAiEdit } = {}) {
  const toasts = [], timers = new Map(); let nextTimer = 0, focused = 0, renderer;
  const mocks = {
    'react-native': { View: 'View', Text: 'Text', TextInput: 'TextInput', ScrollView: 'ScrollView' },
    '@getpaseo/plugin/client': { useTranslation: () => ({ t, locale: 'en' }) },
    '@getpaseo/plugin/client/ui': { TextInput: 'TextInput', Icon: 'Icon', copyText: async () => { if (copyError) throw copyError; },
      useToast: () => ({ show: (message, options) => toasts.push({ message, ...options }), error: (message) => toasts.push({ message, variant: 'error' }) }) },
    './source-editor': { SourceEditor: 'SourceEditor' }, './json-viewer': { JsonViewer: 'JsonViewer' }, './json-table': { JsonTable: 'JsonTable' },
    './toolbar-button': { ToolbarButton: 'ToolbarButton' }, './pane-input-style': inputStyle, './pane-layout': paneLayout, './messages': { messages: {} },
    './web': { bindJsonUndoShortcut: () => () => {}, bindJsonFindShortcut: () => () => {}, readClipboardText: async () => { if (clipboardError) throw clipboardError; return clipboardValue; } },
    '../shared/edit-history': editHistory, '../shared/ai-edit': aiEdit, '../shared/format-json': formatter, '../shared/clipboard-json': clipboard, '../shared/errors': errors, '../shared/json-table': tables,
  };
  const module = { exports: {} };
  vm.runInNewContext(code, { Error, module, exports: module.exports, require: (id) => mocks[id] ?? require(id),
    AbortController, setTimeout: (fn) => { const id = ++nextTimer; timers.set(id, fn); return id; }, clearTimeout: (id) => timers.delete(id) });
  await act(async () => renderer = create(React.createElement(module.exports.JsonPanel, {
    theme: { colors: {} }, layout: { compact: false }, tab: { state: automatic ? undefined : { clipboardReadAttempted: true }, setState() {} }, initialSource, onAiEdit,
  }), { createNodeMock: () => ({ focus: () => focused++ }) }));
  await act(async () => { const pending = [...timers.values()]; timers.clear(); pending.forEach((fn) => fn()); });
  return { renderer, toasts, focused: () => focused,
    press: async (label) => act(async () => renderer.root.findAllByType('ToolbarButton').find((node) => node.props.label === label).props.onPress()),
    checkNoBanner: () => assert.equal(renderer.root.findAllByType('View').filter((node) => node.props.style?.borderBottomWidth === 1).length, 2),
    close: async () => act(async () => renderer.unmount()),
  };
}
test('empty clipboard uses an informational toast and preserves the current JSON', async () => {
  for (const clipboardValue of ['', ' \n\t']) {
    const panel = await mount({ clipboardValue });
    await panel.press(en.pasteClipboard);
    assert.equal(panel.toasts[0].message, en.notices.clipboardEmpty);
    assert.equal(panel.toasts[0].variant, 'info');
    assert.equal(panel.renderer.root.findByType('SourceEditor').props.value, '{"keep":true}');
    panel.checkNoBanner(); await panel.close();
  }
});
test('manual clipboard failures use error toasts and return focus to the source', async () => {
  for (const code of ['clipboardDenied', 'clipboardUnavailable', 'clipboardNative']) {
    const panel = await mount({ clipboardError: new errors.FormatterError(code) });
    await panel.press(en.pasteClipboard);
    assert.equal(panel.toasts[0].message, en.errors[code]);
    assert.equal(panel.toasts[0].variant, 'error');
    assert.equal(panel.focused(), 1);
    panel.checkNoBanner(); await panel.close();
  }
});
test('copy failure and unsupported Ask Agent keep using transient toasts', async () => {
  const panel = await mount({ copyError: new Error('denied') });
  await panel.press(en.copyResult);
  assert.equal(panel.toasts[0].message, en.notices.copyFailed);
  assert.equal(panel.toasts[0].variant, 'error');
  await panel.press(en.askAgent);
  assert.equal(panel.toasts[1].message, en.paseoOnly);
  assert.equal(panel.toasts[1].variant, 'info');
  panel.checkNoBanner(); await panel.close();
});
test('automatic clipboard failures remain silent, while invalid JSON retains inline diagnostics', async () => {
  const auto = await mount({ automatic: true, initialSource: '', clipboardError: new errors.FormatterError('clipboardDenied') });
  assert.equal(auto.toasts.length, 0); await auto.close();
  const invalid = await mount({ initialSource: '{broken' });
  assert.equal(invalid.toasts.length, 0);
  assert.ok(invalid.renderer.root.findAllByType('Text').some((node) => node.props.accessibilityRole === 'alert'));
  await invalid.close();
});

test('AI edit receives the formatted JSON and instruction, then Undo restores the exact original', async () => {
  const calls = [], original = ' { "keep" : true } ';
  const panel = await mount({ initialSource: original, onAiEdit: async (...args) => { calls.push(args); return '{"keep":false}'; } });
  await panel.press(en.aiEdit);
  const revert = () => panel.renderer.root.findAllByType('ToolbarButton').find((button) => button.props.label === en.undoEdit);
  assert.equal(revert().props.disabled, true);
  await act(async () => panel.renderer.root.findByType('TextInput').props.onChangeText('Set keep to false'));
  await panel.press(en.applyAiEdit);
  assert.deepEqual(JSON.parse(calls[0][0]), { keep: true });
  assert.equal(calls[0][1], 'Set keep to false'); assert.equal(calls[0][2].aborted, false);
  assert.equal(panel.renderer.root.findByType('SourceEditor').props.value, '{"keep":false}');
  assert.equal(panel.renderer.root.findByType('TextInput').props.value, '');
  let undoCard = panel.renderer.root.findAllByType('ToolbarButton').find((button) => button.props.label === en.undoEdit).parent;
  while (undoCard && undoCard.props.testID !== 'paseo-json-ai-card') undoCard = undoCard.parent;
  assert.ok(undoCard, 'Undo stays in the AI operation card');
  await panel.press(en.undoEdit);
  assert.equal(panel.renderer.root.findByType('SourceEditor').props.value, original);
  assert.equal(revert().props.disabled, true);
  await panel.close();
});

test('AI cannot overwrite edits made while it is running', async () => {
  let finish;
  const panel = await mount({ onAiEdit: () => new Promise((resolve) => finish = resolve) });
  await panel.press(en.aiEdit);
  await act(async () => panel.renderer.root.findByType('TextInput').props.onChangeText('Change keep'));
  await panel.press(en.applyAiEdit);
  assert.equal(panel.renderer.root.findAllByType('ToolbarButton').some((button) => button.props.loading), true);
  await act(async () => panel.renderer.root.findByType('SourceEditor').props.onChangeText('{"manual":true}'));
  await act(async () => finish('{"ai":true}'));
  assert.equal(panel.renderer.root.findByType('SourceEditor').props.value, '{"manual":true}');
  assert.equal(panel.toasts.at(-1).message, en.aiSourceChanged);
  await panel.close();
});
test('the header only toggles the AI card and keeps a running request alive while collapsed', async () => {
  let finish, signal;
  const panel = await mount({ onAiEdit: (text, instruction, input) => { signal = input; return new Promise((resolve) => finish = resolve); } });
  await panel.press(en.aiEdit);
  await act(async () => panel.renderer.root.findByType('TextInput').props.onChangeText('Edit'));
  await panel.press(en.applyAiEdit);
  const header = () => panel.renderer.root.findAllByType('ToolbarButton').find((button) => button.props.label === en.aiEdit);
  assert.equal(Boolean(header().props.loading), false);
  assert.equal(Boolean(header().props.disabled), false);
  assert.equal(header().props.selected, true);
  await panel.press(en.aiEdit);
  assert.equal(header().props.selected, false);
  assert.equal(panel.renderer.root.findAllByType('TextInput').length, 0);
  assert.equal(signal.aborted, false);
  await panel.press(en.aiEdit);
  assert.equal(panel.renderer.root.findByType('TextInput').props.value, 'Edit');
  assert.equal(panel.renderer.root.findAllByType('ToolbarButton').find((button) => button.props.label === en.aiEditing).props.loading, true);
  await panel.press(en.aiEdit);
  await act(async () => finish('{"ai":true}'));
  assert.equal(panel.renderer.root.findAllByType('TextInput').length, 0, 'completion respects the collapsed state');
  await panel.press(en.aiEdit);
  assert.equal(panel.renderer.root.findAllByType('ToolbarButton').some((button) => button.props.label === en.undoEdit), true);
  await panel.close();
});

test('invalid AI output preserves source and shows an error toast', async () => {
  const panel = await mount({ onAiEdit: async () => 'not json' });
  await panel.press(en.aiEdit);
  await act(async () => panel.renderer.root.findByType('TextInput').props.onChangeText('Change keep'));
  await panel.press(en.applyAiEdit);
  assert.equal(panel.renderer.root.findByType('SourceEditor').props.value, '{"keep":true}');
  assert.equal(panel.toasts.at(-1).message, en.aiInvalidResult);
  assert.equal(panel.toasts.at(-1).variant, 'error');
  await panel.close();
});

test('cancelled AI results are ignored and standalone AI edit uses an info toast', async () => {
  let finish, signal;
  const panel = await mount({ onAiEdit: (text, instruction, input) => { signal = input; return new Promise((resolve) => finish = resolve); } });
  await panel.press(en.aiEdit);
  await act(async () => panel.renderer.root.findByType('TextInput').props.onChangeText('Edit'));
  await panel.press(en.applyAiEdit);
  await panel.press(en.cancelAiEdit);
  assert.equal(signal.aborted, true);
  await act(async () => finish('{"ai":true}'));
  assert.equal(panel.renderer.root.findByType('SourceEditor').props.value, '{"keep":true}');
  assert.equal(panel.toasts.length, 0);
  await panel.close();
  const web = await mount(); await web.press(en.aiEdit);
  assert.equal(web.toasts.at(-1).message, en.aiPaseoOnly);
  assert.equal(web.toasts.at(-1).variant, 'info');
  await web.close();
});
