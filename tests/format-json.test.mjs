import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatJson, MAX_INPUT_LENGTH } from '../shared/format-json.ts';

test('decodes multi-encoded roots and nested strings discovered in objects and arrays', () => {
  const source = JSON.stringify(JSON.stringify({ payload: JSON.stringify({ items: [JSON.stringify({ detail: JSON.stringify({ ok: true }) })] }) }));
  const result = formatJson(source);
  const expected = { payload: { items: [{ detail: { ok: true } }] } };
  assert.deepEqual(result.value, expected);
  assert.equal(result.text, JSON.stringify(expected, null, 2));
  assert.equal(result.decodedStrings, 4);
  assert.equal(result.maxDepth, 5);
});
test('preserves normal text and malformed inner JSON, parses scalar strings on request', () => {
  const source = JSON.stringify({ id: '123', bool: 'true', nil: 'null', text: 'hello', broken: '{oops', quoted: JSON.stringify('hello') });
  assert.deepEqual(formatJson(source).value, { id: '123', bool: 'true', nil: 'null', text: 'hello', broken: '{oops', quoted: 'hello' });
  assert.deepEqual(formatJson(source, { parseScalars: true }).value, { id: 123, bool: true, nil: null, text: 'hello', broken: '{oops', quoted: 'hello' });
});
test('handles empty containers, scalar roots, whitespace and four-space output', () => {
  for (const source of ['null', 'true', '123', '"hello"', '{}', '[]', '{"a":[{},[],null,"文 字\\n"]}']) {
    assert.equal(formatJson(`  ${source}  `, { indent: 4 }).text, JSON.stringify(JSON.parse(source), null, 4));
  }
});
test('treats __proto__ and constructor as ordinary keys', () => {
  const result = formatJson('{"__proto__":"{\\"polluted\\":true}","constructor":"{}"}');
  assert.equal(Object.getPrototypeOf(result.value), Object.prototype);
  assert.deepEqual(result.value.__proto__, { polluted: true });
  assert.equal({}.polluted, undefined);
  assert.deepEqual(JSON.parse(result.text), JSON.parse('{"__proto__":{"polluted":true},"constructor":{}}'));
});
test('rejects invalid outer JSON and oversize inputs without returning partial output', () => {
  assert.throws(() => formatJson(''), { code: "emptyInput" });
  assert.throws(() => formatJson('{oops'), { code: "invalidJson" });
  assert.throws(() => formatJson(' '.repeat(MAX_INPUT_LENGTH) + '{}'), { code: "inputLimit" });
  assert.throws(() => formatJson('[' + '0,'.repeat(200_000) + '0]'), { code: "nodeLimit" });
});
test('formats very deep structures iteratively and reports output limits explicitly', () => {
  const source = '['.repeat(1200) + '0' + ']'.repeat(1200);
  const result = formatJson(source);
  assert.equal(result.maxDepth, 1200);
  assert.equal(result.text.replace(/\s/g, ''), source);
  assert.throws(() => formatJson('['.repeat(2100) + '0' + ']'.repeat(2100)), { code: "outputLimit" });
});
