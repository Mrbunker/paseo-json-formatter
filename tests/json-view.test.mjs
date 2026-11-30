import { test } from 'node:test';
import assert from 'node:assert/strict';
import { indexJsonLines, tokenizeJsonLine, visibleJsonLines } from '../shared/json-view.ts';

test('folds objects and arrays, retains full line numbers and nested fold state', () => {
  const text = JSON.stringify({ user: { name: 'Ada' }, items: [1, { ok: true }] }, null, 2);
  const index = indexJsonLines(text);
  const userLine = index.lines.findIndex((line) => line.includes('"user":'));
  const itemsLine = index.lines.findIndex((line) => line.includes('"items":'));
  const nestedLine = index.lines.findIndex((line, i) => i > itemsLine && line.trim() === '{');
  const closed = new Set([userLine, nestedLine]);
  const visible = visibleJsonLines(index, closed);
  assert.equal(visible.find((line) => line.index === userLine).suffix, '},');
  assert.equal(visible.some((line) => line.text.includes('"name"')), false);
  assert.equal(visible.some((line) => line.text.includes('"ok"')), false);
  assert.equal(visible.find((line) => line.index === itemsLine).collapsed, false);
  assert.equal(visibleJsonLines(index, new Set()).map((line) => line.text).join('\n'), text);
  const root = visibleJsonLines(index, new Set(index.folds.keys()));
  assert.equal(root.length, 1);
  assert.equal(root[0].suffix, '}');
});
test('tokenizes keys, escaped string values, numbers and JSON literals separately', () => {
  for (const line of [
    '  "key": "escaped \\" quote and { brackets }",',
    '  "value": -1.25e+3,',
    '  "bool": true,',
    '  "none": null',
  ]) {
    const tokens = tokenizeJsonLine(line);
    assert.equal(tokens.map((token) => token.text).join(''), line);
    assert.equal(tokens.find((token) => token.kind === 'key').text.startsWith('"'), true);
  }
  assert.equal(tokenizeJsonLine('"v": -1.25e+3').find((token) => token.kind === 'number').text, '-1.25e+3');
  assert.equal(tokenizeJsonLine('"v": false').find((token) => token.kind === 'literal').text, 'false');
});
test('does not fold delimiters in strings or empty containers', () => {
  const text = JSON.stringify({ text: '{', bracket: ']', empty: {}, array: [], quote: '"' }, null, 2);
  const index = indexJsonLines(text);
  assert.equal(index.folds.size, 1);
  assert.equal(index.folds.get(0), index.lines.length - 1);
});
test('indexes deeply nested JSON iteratively', () => {
  const text = Array.from({ length: 1500 }, (_, i) => ' '.repeat(i) + '[').join('\n') + '\n0\n' +
    Array.from({ length: 1500 }, (_, i) => ' '.repeat(1499 - i) + ']').join('\n');
  const index = indexJsonLines(text);
  assert.equal(index.folds.size, 1500);
  assert.equal(visibleJsonLines(index, new Set([0])).length, 1);
});
