import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PluginAttachmentItemSchema } from '@getpaseo/plugin';
import { jsonAttachment } from '../shared/json-attachment.ts';

test('JSON reference preserves the complete snapshot and has a valid attachment identity', () => {
  const text = JSON.stringify({ items: [{ name: '废弃', nested: { value: '```' } }] }, null, 4);
  const item = jsonAttachment(text, 'snapshot-1');
  assert.equal(item.text, text);
  assert.equal(item.id, 'snapshot-1');
  assert.equal(item.resourceType, 'json');
  assert.equal(PluginAttachmentItemSchema.safeParse(item).success, true);
});
