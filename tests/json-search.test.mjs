import { test } from 'node:test';
import assert from 'node:assert/strict';
import { searchHighlightColor } from '../shared/search-highlight.ts';

test('overlay highlight colors stay translucent for hex and RGB themes', () => {
  assert.equal(searchHighlightColor('#05a', '#80808055', 0.4), '#0055aa66');
  assert.equal(searchHighlightColor('#0055aaff', '#80808055', 0.2), '#0055aa33');
  assert.equal(searchHighlightColor('rgb(0, 85, 170)', '#80808055', 0.4), 'rgba(0, 85, 170, 0.4)');
  assert.equal(searchHighlightColor('var(--accent)', '#80808055', 0.4), '#80808055');
});
import { indexJsonLines, visibleJsonLines } from '../shared/json-view.ts';
import { findJsonMatches, revealJsonMatch } from '../shared/json-search.ts';
import { jsonStringUrl } from '../shared/json-url.ts';

test('searches keys and values case-insensitively with literal text and multiple matches', () => {
  const index = indexJsonLines(JSON.stringify({ needle: 'Needle needle', 'a.b': 1, flag: true }, null, 2));
  assert.equal(findJsonMatches(index, 'needle').length, 3);
  assert.equal(findJsonMatches(index, 'a.b').length, 1);
  assert.equal(findJsonMatches(index, 'true').length, 1);
  assert.equal(findJsonMatches(index, 'missing').length, 0);
  assert.equal(findJsonMatches(index, '').length, 0);
});
test('search offsets highlight JSON escapes corresponding to the decoded value', () => {
  const index = indexJsonLines('{\n  "label": "\\u0068ello\\nworld",\n  "emoji": "\\uD83D\\uDE00"\n}');
  const hello = findJsonMatches(index, 'hello')[0];
  assert.equal(index.lines[hello.line].slice(hello.start, hello.end), '\\u0068ello');
  const newline = findJsonMatches(index, '\n')[0];
  assert.equal(index.lines[newline.line].slice(newline.start, newline.end), '\\n');
  const emoji = findJsonMatches(index, '😀')[0];
  assert.equal(index.lines[emoji.line].slice(emoji.start, emoji.end), '\\uD83D\\uDE00');
});
test('reveals only ancestors that hide a match, preserving other collapsed nodes', () => {
  const index = indexJsonLines(JSON.stringify({ nested: [{ value: 'target' }], sibling: { value: 'other' } }, null, 2));
  const hit = findJsonMatches(index, 'target')[0];
  const collapsed = new Set(index.folds.keys());
  assert.equal(visibleJsonLines(index, collapsed).some((row) => row.index === hit.line), false);
  const next = revealJsonMatch(index, collapsed, hit.line);
  assert.equal(visibleJsonLines(index, next).some((row) => row.index === hit.line), true);
  const sibling = index.lines.findIndex((line) => line.includes('"sibling"'));
  assert.equal(next.has(sibling), true);
});
test('URL detection decodes JSON escapes and accepts only absolute HTTP(S) strings', () => {
  assert.equal(jsonStringUrl('"https:\\/\\/example.com\\/a?q=1#part"'), 'https://example.com/a?q=1#part');
  assert.equal(jsonStringUrl(JSON.stringify('http://localhost:3000/path')), 'http://localhost:3000/path');
  for (const raw of ['"javascript:alert(1)"', '"file:///tmp/test"', '"ftp://example.com"', '"https://"', '"https://example.com/has space"', '"not a link"', '1']) {
    assert.equal(jsonStringUrl(raw), undefined);
  }
});
