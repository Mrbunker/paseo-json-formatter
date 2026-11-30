import { test } from 'node:test';
import assert from 'node:assert/strict';
import { indexJsonCopyNodes, jsonNodeCopyText, jsonNodePath } from '../shared/json-node-copy.ts';

function nodeAt(text, fragment) {
  const line = text.split('\n').findIndex((line) => line.includes(fragment));
  const node = indexJsonCopyNodes(text).get(line);
  assert.ok(node, `Missing node for ${fragment}`);
  return node;
}

test('copies escaped keys, array indices and numeric object keys as correct JSONPath', () => {
  const text = JSON.stringify({ payload: [{ 'a.b': { 'quote"\\key': 'ok' } }], '0': false }, null, 2);
  assert.equal(jsonNodePath(nodeAt(text, 'quote')), '$.payload[0]["a.b"]["quote\\"\\\\key"]');
  assert.equal(jsonNodePath(nodeAt(text, '"0"')), '$["0"]');
  assert.equal(jsonNodePath(indexJsonCopyNodes(text).get(0)), '$');
});
test('copy value unquotes strings, while copy node JSON retains a valid JSON string', () => {
  const value = 'quote " and newline\n and slash\\ and 字符';
  const text = JSON.stringify({ message: value, empty: '', flag: false, nil: null, zero: 0 }, null, 2);
  const node = nodeAt(text, '"message"');
  assert.equal(jsonNodeCopyText(text, node, 'value'), value);
  assert.equal(jsonNodeCopyText(text, node, 'json'), JSON.stringify(value));
  assert.equal(jsonNodeCopyText(text, nodeAt(text, '"empty"'), 'value'), '');
  assert.equal(jsonNodeCopyText(text, nodeAt(text, '"flag"'), 'value'), 'false');
  assert.equal(jsonNodeCopyText(text, nodeAt(text, '"nil"'), 'value'), 'null');
  assert.equal(jsonNodeCopyText(text, nodeAt(text, '"zero"'), 'value'), '0');
});
test('copies a complete container even when it is folded, without parent key or trailing comma', () => {
  const expected = { data: [1, 'two', { ok: true }], empty: {} };
  const text = JSON.stringify({ parent: { selected: expected, sibling: 'ignored' } }, null, 4);
  const node = nodeAt(text, '"selected"');
  assert.equal(jsonNodeCopyText(text, node, 'value'), JSON.stringify(expected));
  assert.equal(jsonNodeCopyText(text, node, 'json'), JSON.stringify(expected, null, 4));
  assert.equal(jsonNodePath(node), '$.parent.selected');
  const closeLine = text.slice(0, node.end).split('\n').length - 1;
  assert.equal(jsonNodePath(indexJsonCopyNodes(text).get(closeLine)), "$.parent.selected");
});
test('closing lines point to their enclosing container, empty containers and scalar roots work', () => {
  const text = JSON.stringify({ user: { name: 'Ada' }, array: [], object: {} }, null, 2);
  const nodes = indexJsonCopyNodes(text);
  const user = nodes.get(1);
  assert.equal(nodes.get(3), user);
  assert.equal(jsonNodePath(nodes.get(3)), '$.user');
  assert.equal(jsonNodeCopyText(text, nodeAt(text, '"array"'), 'value'), '[]');
  assert.equal(jsonNodeCopyText(text, nodeAt(text, '"object"'), 'json'), '{}');
  for (const source of ['null', 'true', '42', '"text"', '[]', '{}']) {
    const node = indexJsonCopyNodes(source).get(0);
    assert.equal(jsonNodePath(node), '$');
    assert.equal(jsonNodeCopyText(source, node, 'json'), source);
  }
});
test('copies numbers from source tokens without introducing rounding', () => {
  const text = '{\n  "id": 900719925474099312345,\n  "obj": {\n    "id": 900719925474099312345\n  }\n}';
  assert.equal(jsonNodeCopyText(text, nodeAt(text, '"id"'), 'value'), '900719925474099312345');
  assert.equal(jsonNodeCopyText(text, nodeAt(text, '"obj"'), 'value'), '{"id":900719925474099312345}');
});
test('indexes deeply nested containers and paths without recursive parsing', () => {
  const depth = 1200;
  const text = Array.from({ length: depth }, (_, i) => ' '.repeat(i) + '[').join('\n') + '\n' + ' '.repeat(depth) + '0\n' +
    Array.from({ length: depth }, (_, i) => ' '.repeat(depth - 1 - i) + ']').join('\n');
  const nodes = indexJsonCopyNodes(text);
  assert.equal(jsonNodePath(nodes.get(depth)), '$' + '[0]'.repeat(depth));
  assert.equal(jsonNodeCopyText(text, nodes.get(0), 'value'), '['.repeat(depth) + '0' + ']'.repeat(depth));
});
