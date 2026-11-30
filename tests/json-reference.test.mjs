import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
import * as attachments from '../shared/json-attachment.ts';

const require = createRequire(import.meta.url);
const module = { exports: {} };
const code = ts.transpileModule(readFileSync(new URL('../client/json-reference.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const mocks = { '../shared/json-attachment': attachments, './messages': { messages: { message: (key) => key } } };
vm.runInNewContext(code, { module, exports: module.exports, require: (id) => mocks[id] ?? require(id) });
const { addJsonReference } = module.exports;

function fixture() {
  const sources = new Map(), snapshots = [];
  const client = { addAttachmentSource(source) {
    assert.equal(sources.has(source.id), false);
    sources.set(source.id, source);
    return () => sources.delete(source.id);
  } };
  // Match Paseo's source lookup at add time and independent stored snapshot.
  const composer = { addAttachment({ sourceId, item }) {
    const source = sources.get(sourceId);
    if (!source) throw new Error('Unknown attachment source');
    snapshots.push({ sourceTitle: source.title, sourceIcon: source.icon, item: { ...item } });
  } };
  return { client, composer, sources, snapshots };
}

test('Ask Agent retains snapshots while leaving no source in the attachment menu', () => {
  const { client, composer, sources, snapshots } = fixture();
  for (const text of ['{"value":1}', '{"value":2}']) {
    addJsonReference(client, composer, attachments.jsonAttachment(text));
    assert.equal(sources.size, 0);
    assert.equal(snapshots.at(-1).item.text, text);
    assert.equal(snapshots.at(-1).sourceIcon, 'Braces');
  }
  assert.equal(snapshots[0].item.text, '{"value":1}');
});

test('failed attachment addition removes the source as well', () => {
  const { client, sources } = fixture();
  assert.throws(() => addJsonReference(client, { addAttachment() { throw new Error('failed'); } }, attachments.jsonAttachment('{}')), /failed/);
  assert.equal(sources.size, 0);
});
