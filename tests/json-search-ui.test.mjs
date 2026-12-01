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
import * as lines from '../shared/json-view.ts';
import * as copies from '../shared/json-node-copy.ts';
import * as syntax from '../shared/syntax-colors.ts';
import * as search from '../shared/json-search.ts';
import * as urls from '../shared/json-url.ts';
import * as highlight from '../shared/search-highlight.ts';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const require = createRequire(import.meta.url);
const en = JSON.parse(readFileSync(new URL('../client/locales/en.json', import.meta.url), 'utf8'));
const t = (key, values = {}) => (en[key] ?? key).replace(/{{([^},]+)(?:, number)?}}/g, (_, name) => String(values[name]));
function Modal({ open, children }) { return open ? React.createElement('Modal', null, children) : null; }
Modal.Content = ({ children }) => React.createElement('ModalContent', null, children);
const FlatList = React.forwardRef(({ data, renderItem }, ref) => React.createElement('FlatList', { ref }, data.map((item, i) => React.createElement(React.Fragment, { key: i }, renderItem({ item, index: i })))));
let openedUrl, scrolls = [];
const mocks = {
  'react-native': { Platform: { OS: 'ios' }, Pressable: 'Pressable', Text: 'Text', View: 'View', ScrollView: 'ScrollView' },
  '@getpaseo/plugin/client': { useTranslation: () => ({ t }), openExternalUrl: async (url) => openedUrl = url },
  '@getpaseo/plugin/client/ui': { FlatList, Modal, Icon: 'Icon', TextInput: 'TextInput', copyText: async () => {}, useToast: () => ({ error: assert.fail }) },
  '../shared/json-view': lines, '../shared/json-node-copy': copies, '../shared/syntax-colors': syntax,
  '../shared/json-search': search, '../shared/json-url': urls,
  './json-node-menu': { JsonNodeMenu: 'JsonNodeMenu' }, './toolbar-button': { ToolbarButton: 'ToolbarButton' }, './pane-input-style': inputStyle, './pane-layout': paneLayout, './messages': { messages: {} },
  './web': { bindJsonContextMenu: () => () => {}, bindJsonFindShortcut: () => () => {}, bindJsonSearchKeys: () => () => {}, focusJsonMenu() {} },
};
mocks['../shared/search-highlight'] = highlight;
const barCode = ts.transpileModule(readFileSync(new URL('../client/search-bar.tsx', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020 } }).outputText;
const barModule = { exports: {} };
vm.runInNewContext(barCode, { module: barModule, exports: barModule.exports, require: (id) => mocks[id] ?? require(id) });
mocks['./search-bar'] = barModule.exports;
const code = ts.transpileModule(readFileSync(new URL('../client/json-viewer.tsx', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020 } }).outputText;
const module = { exports: {} };
vm.runInNewContext(code, { module, exports: module.exports, require: (id) => mocks[id] ?? require(id), setTimeout, clearTimeout });
const { JsonViewer } = module.exports;
const theme = { colors: { surface0: '#fff', surface1: '#fafafa', surface2: '#eee', foreground: '#111', foregroundMuted: '#777', accent: '#05a', accentForeground: '#fff', border: '#ddd' } };
async function mount(text, onSearchOpenChange) {
  const ref = React.createRef(); let renderer;
  await act(async () => { renderer = create(React.createElement(JsonViewer, { text, theme, ref, onSearchOpenChange }), { createNodeMock: () => ({ focus() {}, blur() {}, scrollTo() {}, scrollToIndex: (value) => scrolls.push(value.index) }) }); });
  const area = renderer.root.findAllByType('View').find((node) => node.props.onLayout);
  await act(async () => area.props.onLayout({ nativeEvent: { layout: { width: 360, height: 240 } } }));
  return { renderer, ref };
}
const button = (renderer, label) => renderer.root.findAllByType('ToolbarButton').find((node) => node.props.label === label);
const counter = (renderer, text) => renderer.root.findAllByType('Text').some((node) => node.props.children === text);

test('search reveals folded ancestors, scrolls to matches and wraps next/previous navigation', async () => {
  const { renderer, ref } = await mount(JSON.stringify({ outer: { items: [{ title: 'needle' }], other: { title: 'needle' } } }, null, 2));
  await act(async () => ref.current.collapseAll());
  assert.equal(renderer.root.findAllByType('Pressable').filter((node) => node.props.nativeID?.startsWith('paseo-json-node-')).length, 1);
  await act(async () => ref.current.openSearch());
  await act(async () => renderer.root.findByType('TextInput').props.onChangeText('needle'));
  assert.ok(counter(renderer, '1 / 2'));
  assert.ok(scrolls.length > 0);
  const first = scrolls.at(-1);
  await act(async () => button(renderer, 'Next match').props.onPress());
  assert.ok(counter(renderer, '2 / 2'));
  assert.ok(scrolls.at(-1) > first);
  await act(async () => button(renderer, 'Next match').props.onPress());
  assert.ok(counter(renderer, '1 / 2'));
  await act(async () => button(renderer, 'Previous match').props.onPress());
  assert.ok(counter(renderer, '2 / 2'));
  await act(async () => button(renderer, 'Close search').props.onPress());
  assert.equal(renderer.root.findAllByType('TextInput').length, 0);
  await act(async () => renderer.unmount());
});
test('a single match can be revealed again after manually collapsing, and URL values open via Paseo', async () => {
  const { renderer, ref } = await mount(JSON.stringify({ data: { url: 'https://example.com/a' } }, null, 2));
  await act(async () => ref.current.openSearch());
  await act(async () => renderer.root.findByType('TextInput').props.onChangeText('example'));
  assert.ok(counter(renderer, '1 / 1'));
  await act(async () => ref.current.collapseAll());
  await act(async () => button(renderer, 'Next match').props.onPress());
  const link = renderer.root.findAllByType('Text').find((node) => node.props.accessibilityRole === 'link');
  assert.ok(link);
  await act(async () => link.props.onPress());
  assert.equal(openedUrl, 'https://example.com/a');
  await act(async () => renderer.unmount());
});

test('web JSON uses ordinary row containers and live highlights survive result updates', async () => {
  mocks['react-native'].Platform.OS = 'web';
  const states = [], onSearchOpenChange = (open) => states.push(open);
  const { renderer, ref } = await mount(JSON.stringify({ first: 'foo', second: 'foo' }, null, 2), onSearchOpenChange);
  const rows = () => renderer.root.findAllByType('View').filter((node) => node.props.nativeID?.startsWith('paseo-json-node-'));
  assert.ok(rows().length > 0); assert.ok(rows().every((node) => node.props.style.cursor === 'auto'));
  assert.equal(renderer.root.findAllByType('Pressable').filter((node) => node.props.nativeID?.startsWith('paseo-json-node-')).length, 0);
  await act(async () => ref.current.openSearch()); assert.equal(states.at(-1), true);
  await act(async () => renderer.root.findByType('TextInput').props.onChangeText('foo'));
  assert.ok(counter(renderer, '1 / 2'));
  assert.ok(renderer.root.findAllByType('Text').some((node) => node.props.style?.backgroundColor === '#0055aa66'));
  await act(async () => button(renderer, 'Next match').props.onPress());
  await act(async () => renderer.update(React.createElement(JsonViewer, { text: JSON.stringify({ first: 'foo' }, null, 2), theme, ref, onSearchOpenChange })));
  assert.equal(renderer.root.findByType('TextInput').props.value, 'foo');
  assert.ok(counter(renderer, '1 / 1'));
  await act(async () => button(renderer, 'Next match').props.onPress()); assert.ok(counter(renderer, '1 / 1'));
  await act(async () => renderer.root.findByType('TextInput').props.onChangeText('absent'));
  assert.ok(counter(renderer, 'No matches')); assert.equal(button(renderer, 'Next match').props.disabled, true);
  await act(async () => button(renderer, 'Close search').props.onPress()); assert.equal(states.at(-1), false);
  await act(async () => ref.current.openSearch());
  await act(async () => renderer.unmount()); assert.equal(states.at(-1), false);
  mocks['react-native'].Platform.OS = 'ios';
});
