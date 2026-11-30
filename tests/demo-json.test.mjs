import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEMO_JSON, demoEnabled } from '../web/demo-json.ts';
import { formatJson } from '../shared/format-json.ts';
import { indexJsonTables } from '../shared/json-table.ts';

test('experience flag accepts truthy values and leaves normal or explicit false links empty', () => {
  for (const flag of ['true', '1', 'yes', 'on', 'truly', ' TRUE ']) assert.equal(demoEnabled(flag), true);
  for (const flag of [null, '', ' ', 'false', '0', 'no', 'off', ' FALSE ']) assert.equal(demoEnabled(flag), false);
});
test('demo input is valid, deliberately messy and has multiple layers of encoded JSON', () => {
  const raw = JSON.parse(DEMO_JSON);
  assert.ok(DEMO_JSON.includes('\t') && DEMO_JSON.includes('\n\n'));
  assert.notEqual(DEMO_JSON, JSON.stringify(raw, null, 2));
  assert.equal(typeof raw.payload, 'string');
  assert.equal(typeof JSON.parse(raw.payload), 'string');
  assert.equal(typeof JSON.parse(JSON.parse(raw.payload)), 'string');
  const result = formatJson(DEMO_JSON);
  assert.ok(result.decodedStrings >= 15);
  assert.equal(result.value.payload.members.length, 3);
  assert.equal(result.value.payload.checks[0].detail.decoded, true);
  assert.equal(result.value.payload.members[0].preferences.notifications.push, false);
  assert.equal(result.value.activity[0].changes[0].after, '1.0.0');
  assert.equal(result.value.payload.members[2].note, '引号 "quoted"、反斜杠 \\、换行\n都需要保留');
  assert.equal(result.value.malformedInner, '{"unfinished":');
});
test('demo covers multiple arrays, URL links, searchable text and scalar decoding', () => {
  const result = formatJson(DEMO_JSON);
  assert.ok(indexJsonTables(result.text).arrays.length >= 5);
  assert.ok(result.text.includes('废弃 API 检测'));
  assert.equal(result.value.payload.project.homepage, 'https://mrbunker.github.io/paseo-json-formatter/?demo=true');
  assert.equal(result.value.payload.settings.flags.enabled, 'true');
  const decoded = formatJson(DEMO_JSON, { parseScalars: true, indent: 4 });
  assert.equal(decoded.value.payload.settings.flags.enabled, true);
  assert.equal(decoded.value.payload.settings.flags.retries, 3);
  assert.equal(decoded.value.payload.settings.flags.optional, null);
  assert.equal(decoded.value.payload.settings.flags.preserve, '00123');
});
