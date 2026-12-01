import * as paneLayout from '../client/pane-layout.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
import React from 'react';
import { create, act } from 'react-test-renderer';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const require = createRequire(import.meta.url);
function load(file, mocks) {
  const code = ts.transpileModule(readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020 } }).outputText;
  const module = { exports: {} };
  vm.runInNewContext(code, { module, exports: module.exports, require: (id) => mocks[id] ?? require(id) });
  return module.exports;
}
const web = load(new URL('../client/web.ts', import.meta.url), { 'react-native': { Platform: { OS: 'web' } }, '../shared/errors': { FormatterError: Error } });
const { ToolbarButton } = load(new URL('../client/toolbar-button.tsx', import.meta.url), {
  'react-native': { ActivityIndicator: 'ActivityIndicator', Pressable: 'Pressable', Text: 'Text', View: 'View' },
  '@getpaseo/plugin/client/ui': { Icon: 'Icon' }, './web': web, './pane-layout': paneLayout,
});
const theme = { colors: { surface2: '#eee', foreground: '#111', foregroundMuted: '#777', accent: '#05a' } };
const props = { theme, compact: false, label: 'Clear', icon: 'Trash2', onPress() {} };

test('disabling an action clears hover and does not restore stale highlight when re-enabled', async () => {
  let renderer;
  await act(async () => { renderer = create(React.createElement(ToolbarButton, props)); });
  let button = () => renderer.root.findByType('Pressable');
  await act(async () => button().props.onHoverIn());
  assert.equal(button().props.style({ pressed: false }).backgroundColor, '#eee');
  await act(async () => renderer.update(React.createElement(ToolbarButton, { ...props, disabled: true })));
  assert.equal(button().props.style({ pressed: false }).backgroundColor, 'transparent');
  await act(async () => renderer.update(React.createElement(ToolbarButton, { ...props, disabled: false })));
  assert.equal(button().props.style({ pressed: false }).backgroundColor, 'transparent');
  await act(async () => renderer.unmount());
});
test('pointer focus has no persistent border; keyboard focus retains an accessible border', async () => {
  let renderer;
  await act(async () => { renderer = create(React.createElement(ToolbarButton, props)); });
  let button = () => renderer.root.findByType('Pressable');
  await act(async () => button().props.onFocus({ currentTarget: { matches: () => false } }));
  assert.equal(button().props.style({ pressed: false }).borderColor, 'transparent');
  await act(async () => button().props.onFocus({ currentTarget: { matches: () => true } }));
  assert.equal(button().props.style({ pressed: false }).borderColor, '#05a');
  await act(async () => button().props.onBlur());
  assert.equal(button().props.style({ pressed: false }).borderColor, 'transparent');
  await act(async () => renderer.unmount());
});

test('loading shows a spinner, reports busy and blocks repeated activation', async () => {
  let renderer;
  await act(async () => renderer = create(React.createElement(ToolbarButton, { ...props, loading: true })));
  const button = () => renderer.root.findByType('Pressable');
  assert.equal(button().props.disabled, true); assert.equal(button().props.accessibilityState.busy, true);
  assert.equal(renderer.root.findAllByType('ActivityIndicator').length, 1);
  assert.equal(renderer.root.findAllByType('Icon').length, 0);
  await act(async () => renderer.update(React.createElement(ToolbarButton, { ...props, loading: false })));
  assert.equal(Boolean(button().props.disabled), false); assert.equal(button().props.accessibilityState.busy, false);
  assert.equal(renderer.root.findAllByType('ActivityIndicator').length, 0);
  await act(async () => renderer.unmount());
});
