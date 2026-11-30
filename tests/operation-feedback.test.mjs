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

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const require = createRequire(import.meta.url);
const en = JSON.parse(readFileSync(new URL('../client/locales/en.json', import.meta.url), 'utf8'));
const t = (key, values = {}) => (key.split('.').reduce((value, part) => value?.[part], en) ?? key)
  .replace(/{{([^},]+)(?:, number)?}}/g, (_, name) => String(values[name]));
const code = ts.transpileModule(readFileSync(new URL('../client/json-panel.tsx', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020 },
}).outputText;
async function mount({ clipboardValue = '', clipboardError, copyError, initialSource = '{"keep":true}', automatic = false } = {}) {
  const toasts = [], timers = new Map(); let nextTimer = 0, focused = 0, renderer;
  const mocks = {
    'react-native': { View: 'View', Text: 'Text', ScrollView: 'ScrollView' },
    '@getpaseo/plugin/client': { useTranslation: () => ({ t, locale: 'en' }) },
    '@getpaseo/plugin/client/ui': { Icon: 'Icon', copyText: async () => { if (copyError) throw copyError; },
      useToast: () => ({ show: (message, options) => toasts.push({ message, ...options }), error: (message) => toasts.push({ message, variant: 'error' }) }) },
    './source-editor': { SourceEditor: 'SourceEditor' }, './json-viewer': { JsonViewer: 'JsonViewer' }, './json-table': { JsonTable: 'JsonTable' },
    './toolbar-button': { ToolbarButton: 'ToolbarButton' }, './messages': { messages: {} },
    './web': { bindJsonFindShortcut: () => () => {}, readClipboardText: async () => { if (clipboardError) throw clipboardError; return clipboardValue; } },
    '../shared/format-json': formatter, '../shared/clipboard-json': clipboard, '../shared/errors': errors, '../shared/json-table': tables,
  };
  const module = { exports: {} };
  vm.runInNewContext(code, { module, exports: module.exports, require: (id) => mocks[id] ?? require(id),
    setTimeout: (fn) => { const id = ++nextTimer; timers.set(id, fn); return id; }, clearTimeout: (id) => timers.delete(id) });
  await act(async () => renderer = create(React.createElement(module.exports.JsonPanel, {
    theme: { colors: {} }, layout: { compact: false }, tab: { state: automatic ? undefined : { clipboardReadAttempted: true }, setState() {} }, initialSource,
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
