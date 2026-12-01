import * as paneLayout from '../client/pane-layout.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
import React from 'react';
import { create, act } from 'react-test-renderer';
import * as tableModel from '../shared/json-table.ts';
import * as nodeCopy from '../shared/json-node-copy.ts';
import * as syntax from '../shared/syntax-colors.ts';
import * as urls from '../shared/json-url.ts';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const require = createRequire(import.meta.url);
const en = JSON.parse(readFileSync(new URL('../client/locales/en.json', import.meta.url), 'utf8'));
const t = (key, options = {}) => (en[key] ?? en[key + '_other'] ?? key).replace(/{{([^},]+)(?:, number)?}}/g, (_, name) => String(options[name]));
function Modal({ open, children, ...props }) { return open ? React.createElement('Modal', props, children) : null; }
Modal.Content = ({ children, ...props }) => React.createElement('ModalContent', props, children);
function FlatList({ data, renderItem, ListHeaderComponent }) {
  return React.createElement('FlatList', null, ListHeaderComponent, data.slice(0, 30).map((item, index) => React.createElement(React.Fragment, { key: index }, renderItem({ item, index }))));
}
let copied, openedUrl;
const mocks = {
  'react-native': { Platform: { OS: 'ios' }, Pressable: 'Pressable', Text: 'Text', View: 'View', ScrollView: 'ScrollView' },
  '@getpaseo/plugin/client': { openExternalUrl: async (url) => openedUrl = url, useTranslation: () => ({ t }) },
  '@getpaseo/plugin/client/ui': { copyText: async (text) => copied = text, FlatList, Modal, Icon: 'Icon', useToast: () => ({ error: assert.fail }) },
  '../shared/json-url': urls, '../shared/json-table': tableModel, '../shared/json-node-copy': nodeCopy, '../shared/syntax-colors': syntax,
  './web': { bindJsonContextMenu: () => () => {}, focusJsonMenu() {} },
  './table-column-header': { TableColumnHeader: 'TableColumnHeader' }, './json-node-menu': { JsonNodeMenu: 'JsonNodeMenu' }, './json-viewer': { JsonViewer: 'JsonViewer' }, './pane-layout': paneLayout, './messages': { messages: {} },
};
const code = ts.transpileModule(readFileSync(new URL('../client/json-table.tsx', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020 } }).outputText;
const module = { exports: {} };
vm.runInNewContext(code, { module, exports: module.exports, require: (id) => mocks[id] ?? require(id), setTimeout, clearTimeout });
const { JsonTable } = module.exports;
const theme = { colors: { surface0: '#fff', surface1: '#fafafa', surface2: '#eee', foreground: '#111', foregroundMuted: '#777', accent: '#05a', border: '#ddd' } };
async function mount(text) {
  let renderer;
  await act(async () => { renderer = create(React.createElement(JsonTable, { text, theme, compact: true }), { createNodeMock: () => ({ scrollTo() {} }) }); });
  const area = renderer.root.findAllByType('View').find((node) => node.props.onLayout);
  await act(async () => area.props.onLayout({ nativeEvent: { layout: { width: 360, height: 240 } } }));
  return renderer;
}

test('table cells open complete details with the original path and support local copying', async () => {
  const renderer = await mount(JSON.stringify({ records: [{ id: 1, meta: { ready: true }, tags: ['a'] }, { id: 2, meta: null }] }, null, 2));
  await act(async () => renderer.root.findAllByType('Pressable').find((node) => node.props.accessibilityLabel === 'Open $.records').props.onPress());
  let cell = () => renderer.root.findAllByType('Pressable').find((node) => node.props.accessibilityLabel === 'Select $.records[0].meta');
  assert.ok(cell());
  await act(async () => cell().props.onPress());
  assert.equal(renderer.root.findAllByType('Modal').length, 0);
  const details = renderer.root.findAllByType('Pressable').find((node) => node.props.accessibilityLabel === 'View details $.records[0].meta');
  await act(async () => details.props.onPress({ stopPropagation() {} }));
  const detail = renderer.root.findByType('JsonViewer');
  assert.equal(detail.props.basePath, '$.records[0].meta');
  assert.deepEqual(JSON.parse(detail.props.text), { ready: true });
  await act(async () => renderer.root.findByType('Modal').props.onOpenChange(false));
  await act(async () => cell().props.onLongPress());
  await act(async () => renderer.root.findByType('JsonNodeMenu').props.onCopy('path'));
  assert.equal(copied, '$.records[0].meta');
  await act(async () => renderer.unmount());
});
test('array selector changes the viewed nested array', async () => {
  const renderer = await mount(JSON.stringify({ records: [{ id: 1, tags: ['a', 'b'] }] }, null, 2));
  await act(async () => renderer.root.findAllByType('Pressable').find((node) => node.props.accessibilityLabel === 'Open $.records').props.onPress());
  const select = renderer.root.findAllByType('Pressable').find((node) => node.props.accessibilityLabel === 'Select an array');
  await act(async () => select.props.onPress());
  const other = renderer.root.findAllByType('Pressable').find((node) => node.props.accessibilityLabel === 'Open $.records[0].tags');
  assert.ok(other);
  await act(async () => other.props.onPress());
  assert.ok(renderer.root.findAllByType('Pressable').some((node) => node.props.accessibilityLabel === 'Select $.records[0].tags[0]'));
  await act(async () => renderer.unmount());
});
test('wide tables render a bounded column window and update it when scrolling', async () => {
  const row = Object.fromEntries(Array.from({ length: 50 }, (_, i) => ['field' + i, i]));
  const renderer = await mount(JSON.stringify([row], null, 2));
  const cells = () => renderer.root.findAllByType('Pressable').filter((node) => node.props.accessibilityLabel?.startsWith('Select $[0].'));
  assert.ok(cells().length <= 8);
  await act(async () => renderer.root.findByType('ScrollView').props.onScroll({ nativeEvent: { contentOffset: { x: 900 } } }));
  assert.equal(cells()[0].props.accessibilityLabel, 'Select $[0].field9');
  assert.ok(cells().length <= 8);
  await act(async () => renderer.unmount());
});

test('table URL cells open through Paseo without opening a details dialog', async () => {
  const renderer = await mount(JSON.stringify([{ url: 'https://example.com/data' }], null, 2));
  const link = renderer.root.findAllByType('Text').find((node) => node.props.accessibilityLabel === 'Open https://example.com/data');
  assert.ok(link);
  await act(async () => link.props.onPress({ stopPropagation() {} }));
  assert.equal(openedUrl, 'https://example.com/data');
  assert.equal(renderer.root.findAllByType('Modal').length, 0);
  await act(async () => renderer.unmount());
});

test('multiple nested arrays show candidates instead of choosing an arbitrary first array', async () => {
  const renderer = await mount(JSON.stringify({ tags: ['a'], records: [{ id: 1 }] }, null, 2));
  assert.equal(renderer.root.findAllByType('ScrollView').length, 0);
  assert.ok(renderer.root.findAllByType('Text').some((node) => node.props.children === 'Choose the array you want to view as a table.'));
  const records = renderer.root.findAllByType('Pressable').find((node) => node.props.accessibilityLabel === 'Open $.records');
  await act(async () => records.props.onPress());
  assert.ok(renderer.root.findAllByType('Pressable').some((node) => node.props.accessibilityLabel === 'Select $.records[0].id'));
  await act(async () => renderer.unmount());
});
test('nested fields display as path columns and unquoted text; clipboard retains JSON quotes', async () => {
  const renderer = await mount(JSON.stringify([{ user: { name: 'Ada' } }], null, 2));
  assert.ok(renderer.root.findAllByType('TableColumnHeader').some((node) => node.props.label === 'user.name'));
  assert.ok(renderer.root.findAllByType('Text').some((node) => node.props.children === 'Ada'));
  const cell = renderer.root.findAllByType('Pressable').find((node) => node.props.accessibilityLabel === 'Select $[0].user.name');
  await act(async () => cell.props.onPress());
  assert.equal(renderer.root.findAllByType('Modal').length, 0);
  await act(async () => cell.props.onLongPress());
  await act(async () => renderer.root.findByType('JsonNodeMenu').props.onCopy('json'));
  assert.equal(copied, '"Ada"');
  await act(async () => renderer.unmount());
});
test('column resize updates the grid without changing cell identity', async () => {
  const renderer = await mount(JSON.stringify([{ id: 1, name: 'A long descriptive name' }], null, 2));
  const headers = () => renderer.root.findAllByType('TableColumnHeader');
  assert.ok(headers()[0].props.width < headers()[1].props.width);
  await act(async () => headers()[0].props.onResize(220));
  assert.equal(headers()[0].props.width, 220);
  const cell = renderer.root.findAllByType('Pressable').find((node) => node.props.accessibilityLabel === 'Select $[0].id');
  assert.equal(cell.props.style({ pressed: false }).width, 220);
  await act(async () => renderer.unmount());
});
