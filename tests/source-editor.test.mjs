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
import * as searches from '../shared/json-search.ts';
import * as highlight from '../shared/search-highlight.ts';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const require = createRequire(import.meta.url);
const en = JSON.parse(readFileSync(new URL('../client/locales/en.json', import.meta.url), 'utf8'));
const t = (key, values = {}) => (en[key] ?? key).replace(/{{([^},]+)(?:, number)?}}/g, (_, name) => String(values[name]));
const mocks = {
  'react-native': { Platform: { OS: 'ios' }, Text: 'Text', TextInput: 'TextInput', View: 'View' },
  '@getpaseo/plugin/client': { useTranslation: () => ({ t }) }, '@getpaseo/plugin/client/ui': { Icon: 'Icon', TextInput: 'TextInput' },
  '../shared/json-search': searches, './toolbar-button': { ToolbarButton: 'ToolbarButton' }, './pane-input-style': inputStyle, './pane-layout': paneLayout, './messages': { messages: {} },
  './web': { bindSourceActiveLine: () => () => {}, paintSourceActiveLine() {}, bindJsonSearchKeys: () => () => {}, bindJsonFindShortcut: () => () => {}, bindSourceHighlights: (input, matches, active, render) => { render(matches.map((match, i) => ({ x: match.start, y: 0, width: match.end - match.start, height: 14, active: i === active }))); return () => {}; }, revealSourceMatch() {} },
};
mocks['../shared/search-highlight'] = highlight;
const barCode = ts.transpileModule(readFileSync(new URL('../client/search-bar.tsx', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020 } }).outputText;
const barModule = { exports: {} };
vm.runInNewContext(barCode, { module: barModule, exports: barModule.exports, require: (id) => mocks[id] ?? require(id) });
mocks['./search-bar'] = barModule.exports;
const code = ts.transpileModule(readFileSync(new URL('../client/source-editor.tsx', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020 } }).outputText;
const module = { exports: {} };
vm.runInNewContext(code, { module, exports: module.exports, require: (id) => mocks[id] ?? require(id) });
const { SourceEditor } = module.exports;
const theme = { colors: {} };

test('source focus highlights the caret line without a focus border, and follows scroll and blur', async () => {
  let renderer;
  await act(async () => renderer = create(React.createElement(SourceEditor, {
    value: 'first\nsecond\nthird', onChangeText() {}, theme: { colors: { surface1: '#222', accent: '#05a' } },
  })));
  const input = () => renderer.root.findByType('TextInput');
  const row = () => renderer.root.findAllByType('View').find((view) => view.props.testID === 'paseo-json-source-active-line');
  assert.equal(row(), undefined);
  await act(async () => input().props.onFocus());
  assert.equal(row().props.style.top, 4);
  assert.equal(input().props.style.borderWidth, 0);
  assert.equal(input().props.style.outlineWidth, 0);
  await act(async () => input().props.onSelectionChange({ nativeEvent: { selection: { start: 14, end: 14 } } }));
  assert.equal(row().props.style.top, 44);
  assert.equal(row().props.style.backgroundColor, '#222');
  await act(async () => input().props.onScroll({ nativeEvent: { contentOffset: { y: 20 } } }));
  assert.equal(row().props.style.top, 24);
  await act(async () => input().props.onBlur());
  assert.equal(row(), undefined);
  await act(async () => renderer.unmount());
});

test('raw text search works on incomplete JSON and uses literal case-insensitive matches', () => {
  assert.deepEqual(searches.findTextMatches('{"a.b": "FOO foo",', 'foo'), [{ start: 9, end: 12 }, { start: 13, end: 16 }]);
  assert.deepEqual(searches.findTextMatches('a.b aXb', 'a.b'), [{ start: 0, end: 3 }]);
  assert.deepEqual(searches.findTextMatches('anything', ''), []);
});
test('source search counts and cycles ranges, while content edits do not hijack the caret', async () => {
  const ref = React.createRef(); let renderer, ranges = [], focuses = [];
  let value = 'foo foo';
  const onChangeText = (next) => value = next;
  await act(async () => renderer = create(React.createElement(SourceEditor, { value, onChangeText, theme, ref }), {
    createNodeMock: (element) => ({ focus: () => focuses.push(element.props.accessibilityLabel), setNativeProps: (props) => ranges.push(props.selection) }),
  }));
  await act(async () => ref.current.openSearch());
  const search = () => renderer.root.findAllByType('TextInput').find((node) => node.props.accessibilityLabel === 'Search source text');
  const button = (label) => renderer.root.findAllByType('ToolbarButton').find((node) => node.props.label === label);
  await act(async () => search().props.onChangeText('foo'));
  assert.equal(ranges.at(-1).start, 0); assert.equal(ranges.at(-1).end, 3);
  assert.ok(renderer.root.findAllByType('Text').some((node) => node.props.children === '1 / 2'));
  await act(async () => button('Next match').props.onPress());
  assert.equal(ranges.at(-1).start, 4); assert.equal(ranges.at(-1).end, 7);
  assert.equal(focuses.at(-1), 'Original JSON');
  const previous = ranges.length;
  await act(async () => renderer.update(React.createElement(SourceEditor, { value: 'foo xyz foo', onChangeText, theme, ref })));
  assert.equal(ranges.length, previous);
  await act(async () => button('Next match').props.onPress());
  assert.equal(ranges.at(-1).start, 0);
  await act(async () => button('Previous match').props.onPress());
  assert.equal(ranges.at(-1).start, 8);
  await act(async () => button('Close search').props.onPress());
  assert.equal(renderer.root.findAllByType('TextInput').length, 1);
  await act(async () => renderer.unmount());
});

test('web source highlights every hit immediately, preserves search focus and reports open state', async () => {
  mocks['react-native'].Platform.OS = 'web';
  const ref = React.createRef(), states = [], focuses = [], binds = []; let renderer;
  const onSearchOpenChange = (open) => states.push(open);
  mocks['./web'].bindJsonFindShortcut = (input, open) => { binds.push(open); return () => {}; };
  await act(async () => renderer = create(React.createElement(SourceEditor, { value: 'foo foo', onChangeText() {}, theme: { colors: { accent: '#05a', surface2: '#eee' } }, ref, onSearchOpenChange }), {
    createNodeMock: (element) => ({ focus: () => focuses.push(element.props.accessibilityLabel) }),
  }));
  assert.equal(binds.length, 1);
  await act(async () => binds[0]());
  assert.equal(states.at(-1), true);
  const search = () => renderer.root.findAllByType('TextInput').find((node) => node.props.accessibilityLabel === 'Search source text');
  await act(async () => search().props.onChangeText('foo'));
  const hits = () => renderer.root.findAllByType('View').filter((node) => node.props.style?.position === 'absolute' && node.props.style?.width !== undefined);
  assert.equal(hits().length, 2);
  assert.equal(hits()[0].props.style.backgroundColor, '#0055aa66');
  assert.equal(hits()[1].props.style.backgroundColor, '#0055aa33');
  const area = renderer.root.findAllByType('TextInput').find((node) => node.props.accessibilityLabel === 'Original JSON');
  const overlay = renderer.root.findAllByType('View').find((node) => node.props.accessibilityElementsHidden && node.props.style?.zIndex === 2);
  assert.equal(area.props.style.position, 'relative');
  assert.ok(overlay.props.style.zIndex > area.props.style.zIndex);
  assert.equal(area.props.style.backgroundColor, 'transparent');
  const button = (label) => renderer.root.findAllByType('ToolbarButton').find((node) => node.props.label === label);
  await act(async () => button('Next match').props.onPress());
  assert.equal(hits()[1].props.style.backgroundColor, '#0055aa66');
  assert.equal(focuses.at(-1), 'Search source text');
  await act(async () => search().props.onChangeText('absent'));
  assert.equal(hits().length, 0); assert.equal(button('Next match').props.disabled, true);
  await act(async () => button('Close search').props.onPress());
  assert.equal(states.at(-1), false); assert.equal(focuses.at(-1), 'Original JSON');
  await act(async () => ref.current.openSearch());
  await act(async () => renderer.unmount());
  assert.equal(states.at(-1), false);
  mocks['react-native'].Platform.OS = 'ios';
});

test('web source ranges account for normalized clipboard line endings without rewriting input', async () => {
  mocks['react-native'].Platform.OS = 'web';
  const ref = React.createRef(); let renderer;
  const value = 'first\r\n废弃API检测';
  await act(async () => renderer = create(React.createElement(SourceEditor, { value, onChangeText() {}, theme: { colors: { accent: '#05a' } }, ref }), {
    createNodeMock: () => ({ focus() {} }),
  }));
  await act(async () => ref.current.openSearch());
  const search = renderer.root.findAllByType('TextInput').find((node) => node.props.accessibilityLabel === 'Search source text');
  await act(async () => search.props.onChangeText('废弃'));
  const box = renderer.root.findAllByType('View').find((node) => node.props.style?.position === 'absolute' && node.props.style?.width !== undefined);
  assert.equal(box.props.style.left, 6);
  assert.equal(renderer.root.findAllByType('TextInput').find((node) => node.props.accessibilityLabel === 'Original JSON').props.value, value);
  await act(async () => renderer.unmount());
  mocks['react-native'].Platform.OS = 'ios';
});
