import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
import React from 'react';
import { create, act } from 'react-test-renderer';
import { clampTableColumnWidth } from '../shared/json-table.ts';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const require = createRequire(import.meta.url);
let handlers, adjust;
const mocks = {
  'react-native': { Text: 'Text', View: 'View', PanResponder: { create: (config) => { handlers = config; return { panHandlers: {} }; } } },
  '@getpaseo/plugin/client': { useTranslation: () => ({ t: (_, values) => values.column }) },
  '@getpaseo/plugin/client/ui': { Icon: 'Icon' }, '../shared/json-table': { clampTableColumnWidth },
  './messages': { messages: {} }, './web': { bindTableColumnGrip: (_, callback) => { adjust = callback; return () => {}; } },
};
const module = { exports: {} };
const code = ts.transpileModule(readFileSync(new URL('../client/table-column-header.tsx', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020 } }).outputText;
vm.runInNewContext(code, { module, exports: module.exports, require: (id) => mocks[id] ?? require(id) });
const { TableColumnHeader } = module.exports;
test('column dragging uses the starting width, clamps extremes and keyboard uses latest width', async () => {
  let widths = [], renderer;
  const props = { label: 'user.name', width: 120, theme: { colors: {} }, onResize: (width) => widths.push(width) };
  await act(async () => { renderer = create(React.createElement(TableColumnHeader, props)); });
  handlers.onPanResponderGrant();
  handlers.onPanResponderMove({}, { dx: 80 }); assert.equal(widths.at(-1), 200);
  await act(async () => renderer.update(React.createElement(TableColumnHeader, { ...props, width: 200 })));
  handlers.onPanResponderMove({}, { dx: 100 }); assert.equal(widths.at(-1), 220);
  handlers.onPanResponderMove({}, { dx: -1000 }); assert.equal(widths.at(-1), 64);
  handlers.onPanResponderMove({}, { dx: 1000 }); assert.equal(widths.at(-1), 640);
  adjust(-1); assert.equal(widths.at(-1), 180);
  await act(async () => renderer.unmount());
});
