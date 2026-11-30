import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clipboardJson } from '../shared/clipboard-json.ts';
import { formatJson, MAX_INPUT_LENGTH } from '../shared/format-json.ts';

test('auto-import accepts JSON while preserving whitespace and encoded layers', () => {
  const nested = { payload: JSON.stringify({ detail: JSON.stringify({ ok: true }) }) };
  const source = ' \n' + JSON.stringify(nested) + '\n ';
  assert.equal(clipboardJson(source), source);
  assert.deepEqual(formatJson(clipboardJson(source)).value, { payload: { detail: { ok: true } } });
  for (const source of ['[]', '{}', 'null', 'true', '123', '"hello"']) assert.equal(clipboardJson(source), source);
});
test('non-JSON, incomplete JSON, empty and oversized clipboard content are ignored', () => {
  for (const text of ['', '  ', 'hello', 'undefined', '{"partial":', 'NaN', '```json\n{}\n```']) {
    assert.equal(clipboardJson(text), null);
  }
  assert.equal(clipboardJson(' '.repeat(MAX_INPUT_LENGTH) + '{}'), null);
});
