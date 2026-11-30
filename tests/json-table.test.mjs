import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clampTableColumnWidth, defaultJsonTableArray, estimateTableWidths, hasJsonArray, indexJsonTables, jsonTableModel, jsonTableCell, jsonTableColumnKey, tableColumnWindow } from '../shared/json-table.ts';
import { jsonNodeCopyText, jsonNodePath } from '../shared/json-node-copy.ts';
const key = (...path) => jsonTableColumnKey(path);

test('object-array columns merge flattened paths, preserving missing versus null', () => {
  const text = JSON.stringify({ data: [{ id: 1, user: { name: 'Ada', active: true }, extra: null }, { id: 2, user: { name: 'Bob' }, enabled: false }] }, null, 2);
  const index = indexJsonTables(text);
  const model = jsonTableModel(index, index.arrays[0]);
  assert.deepEqual(model.columns.map((column) => column.label), ['id', 'user.name', 'user.active', 'extra', 'enabled']);
  assert.equal(model.rows[1].cells.has(key('extra')), false);
  assert.equal(jsonTableCell(text, model.rows[0].cells.get(key('extra')), index).text, 'null');
  assert.equal(jsonNodePath(model.rows[1].cells.get(key('user', 'name'))), '$.data[1].user.name');
  assert.equal(jsonTableCell(text, model.rows[0].cells.get(key('user', 'name')), index).text, 'Ada');
  assert.equal(jsonNodeCopyText(text, model.rows[0].cells.get(key('user', 'name')), 'json'), '"Ada"');
});
test('arrays remain summarized and scalar rows get a separate Value column', () => {
  const text = JSON.stringify([{ nested: [{ value: 1 }], child: { ok: true } }, 2, null], null, 2);
  const index = indexJsonTables(text);
  assert.deepEqual(index.arrays.map(jsonNodePath), ['$', '$[0].nested']);
  const model = jsonTableModel(index, index.arrays[0]);
  assert.deepEqual(model.columns.map((column) => column.label), ['nested', 'child.ok', '']);
  assert.equal(jsonTableCell(text, model.rows[0].cells.get(key('nested')), index).text, '[ 1 ]');
  assert.equal(jsonTableCell(text, model.rows[1].cells.get(null), index).text, '2');
  assert.equal(jsonTableCell(text, model.rows[2].cells.get(null), index).text, 'null');
  assert.equal(jsonNodePath(jsonTableModel(index, index.arrays[1]).rows[0].cells.get(key('value'))), '$[0].nested[0].value');
});
test('empty arrays and empty objects are represented without invented fields', () => {
  const emptyIndex = indexJsonTables('[]');
  assert.deepEqual(jsonTableModel(emptyIndex, emptyIndex.arrays[0]), { columns: [], rows: [] });
  const text = '[\n  {},\n  {}\n]';
  const index = indexJsonTables(text);
  const model = jsonTableModel(index, index.arrays[0]);
  assert.deepEqual(model.columns, [{ key: null, path: [], label: '' }]);
  assert.equal(jsonTableCell(text, model.rows[0].cells.get(null), index).text, '{}');
});
test('literal dotted names and nested paths stay distinct, with original copy paths', () => {
  const text = JSON.stringify([{ 'a.b': 1, a: { b: 2 }, 'value': 3 }, 4], null, 2);
  const index = indexJsonTables(text);
  const model = jsonTableModel(index, index.arrays[0]);
  assert.deepEqual(model.columns.map((column) => column.label), ['["a.b"]', 'a.b', 'value', '']);
  assert.notEqual(key('a.b'), key('a', 'b'));
  assert.equal(jsonNodePath(model.rows[0].cells.get(key('a.b'))), '$[0]["a.b"]');
  assert.equal(jsonNodePath(model.rows[0].cells.get(key('a', 'b'))), '$[0].a.b');
});
test('strings display decoded values while clipboard JSON remains quoted', () => {
  const text = JSON.stringify([{ value: 'quote " and newline\n文字', blank: '' }], null, 2);
  const index = indexJsonTables(text), model = jsonTableModel(index, index.arrays[0]);
  const node = model.rows[0].cells.get(key('value'));
  assert.equal(jsonTableCell(text, node, index).text, 'quote " and newline\n文字');
  assert.equal(jsonNodeCopyText(text, node, 'json'), JSON.stringify('quote " and newline\n文字'));
  assert.equal(jsonTableCell(text, model.rows[0].cells.get(key('blank')), index).text, '');
});
test('root arrays open directly, multiple nested arrays require a choice', () => {
  assert.equal(defaultJsonTableArray(indexJsonTables('[\n  [1],\n  [2]\n]')), 0);
  assert.equal(defaultJsonTableArray(indexJsonTables(JSON.stringify({ a: [1] }, null, 2))), 0);
  assert.equal(defaultJsonTableArray(indexJsonTables(JSON.stringify({ a: [1], b: [2] }, null, 2))), null);
});
test('column widths reflect contents and variable width windows remain aligned', () => {
  const text = JSON.stringify([{ id: 1, name: 'A reasonably long name', description: 'x'.repeat(500) }], null, 2);
  const index = indexJsonTables(text), model = jsonTableModel(index, index.arrays[0]);
  const widths = estimateTableWidths(text, index, model);
  assert.ok(widths[0] < widths[1]); assert.ok(widths[1] < widths[2]); assert.ok(widths[2] <= 320);
  const window = tableColumnWindow([80, 140, 320, 100], 250, 200);
  assert.deepEqual(window, { first: 1, end: 4, left: 80, total: 640 });
  assert.equal(clampTableColumnWidth(10), 64); assert.equal(clampTableColumnWidth(9999), 640);
});
test('array detection and flattened paths support deep objects iteratively', () => {
  assert.equal(hasJsonArray({ a: { b: [] } }), true); assert.equal(hasJsonArray(null), false);
  let value = []; for (let i = 0; i < 1200; i++) value = { child: value };
  assert.equal(hasJsonArray(value), true);
});
