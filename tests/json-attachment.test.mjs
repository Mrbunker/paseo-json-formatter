import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PluginAttachmentItemSchema } from '@getpaseo/plugin';
import { jsonAttachment, findJsonAttachments } from '../shared/json-attachment.ts';

test('JSON reference preserves the complete snapshot and has a valid attachment identity', () => {
  const text = JSON.stringify({ items: [{ name: '废弃', nested: { value: '```' } }] }, null, 4);
  const item = jsonAttachment(text, 'snapshot-1');
  assert.equal(item.text, text);
  assert.equal(item.id, 'snapshot-1');
  assert.equal(item.resourceType, 'json');
  assert.equal(PluginAttachmentItemSchema.safeParse(item).success, true);
});
test('attachment picker accepts JSON and formats nested strings; invalid queries have no items', () => {
  assert.equal(findJsonAttachments('not JSON').items.length, 0);
  assert.equal(findJsonAttachments('').items.length, 0);
  const result = findJsonAttachments('{"data":"{\\"value\\":1}"}');
  assert.deepEqual(JSON.parse(result.items[0].text), { data: { value: 1 } });
});
