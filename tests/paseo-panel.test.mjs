import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
import React from 'react';
import { create, act } from 'react-test-renderer';
import * as attachments from '../shared/json-attachment.ts';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const require = createRequire(import.meta.url);
const en = JSON.parse(readFileSync(new URL('../client/locales/en.json', import.meta.url), 'utf8'));
const code = ts.transpileModule(readFileSync(new URL('../client/paseo-panel.tsx', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020 },
}).outputText;
async function mount({ recent = true, providers = [], readiness } = {}) {
  let providerReads = 0;
  const creates = [], events = [], composers = new Map(), timers = new Map(); let renderer, nextTimer = 0;
  const template = { provider: 'test', model: 'model-a', currentModeId: 'read-only', thinkingOptionId: 'medium' };
  composers.set('previous', { agent: { options: { fast: true } } });
  const props = { attachJson: (composer, item) => composer.addAttachment({ sourceId: attachments.JSON_ATTACHMENT_SOURCE, item }), workspaceId: 'workspace-1', host: { id: 'host-1' }, navigation: { openAgent: (input) => events.push(['open', input]) } };
  const mocks = {
    '@getpaseo/plugin/client': {
      useTranslation: () => ({ t: (key) => en[key] }), useWorkspace: () => '/workspace',
      useAgents: () => recent ? [{ id: 'previous' }] : [],
      useAgent: (ref, select) => ref ? select(template) : null,
      useComposers: ({ agentId }) => composers.has(agentId) ? [composers.get(agentId)] : [],
      usePaseo: () => ({
        workspaces: { ref: (id) => ({ agents: { create: async (options) => { creates.push({ id, options }); return { id: 'new-agent' }; } } }) },
        providers: { waitForReady: () => { providerReads++; return readiness ?? Promise.resolve({ entries: providers }); } },
      }),
    },
    './ai-edit': { editWithAi() {} }, '../shared/json-attachment': attachments, './messages': { messages: {} }, './json-panel': { JsonPanel: 'JsonPanel' },
  };
  const module = { exports: {} };
  vm.runInNewContext(code, { module, exports: module.exports, require: (id) => mocks[id] ?? require(id),
    setTimeout: (fn) => { const id = ++nextTimer; timers.set(id, fn); return id; }, clearTimeout: (id) => timers.delete(id) });
  const Component = module.exports.PaseoJsonPanel;
  await act(async () => renderer = create(React.createElement(Component, props)));
  return { renderer, creates, events, timers,
    ask: (text, progress) => renderer.root.findByType('JsonPanel').props.onAskAgent(text, progress),
    providerReads: () => providerReads,
    ready: async (focus = () => Promise.resolve()) => {
      composers.set('new-agent', { addAttachment: (item) => events.push(['attach', item]), focus: () => { events.push(['focus']); return focus(); } });
      await act(async () => renderer.update(React.createElement(Component, { ...props })));
    },
  };
}
test('Ask Agent creates an idle workspace session and attaches JSON before focusing, without sending', async () => {
  const fixture = await mount(); let pending;
  const text = '{\n  "name": "废弃"\n}';
  await act(async () => { pending = fixture.ask(text); await Promise.resolve(); });
  assert.equal(fixture.creates.length, 1);
  assert.equal(fixture.creates[0].id, 'workspace-1');
  const { options } = fixture.creates[0];
  assert.equal(options.config.provider, 'test/model-a');
  assert.equal(fixture.providerReads(), 0);
  assert.equal(options.config.modeId, 'read-only');
  assert.equal(options.config.options.fast, true);
  assert.equal('prompt' in options, false);
  assert.equal('attachments' in options, false);
  await act(async () => fixture.ask('another JSON'));
  assert.equal(fixture.creates.length, 1);
  await fixture.ready(); await pending;
  assert.equal(fixture.events[0][0], 'attach');
  assert.equal(fixture.events[0][1].sourceId, attachments.JSON_ATTACHMENT_SOURCE);
  assert.equal(fixture.events[0][1].item.text, text);
  assert.equal(fixture.events[1][0], 'open');
  assert.equal(fixture.events[2][0], 'focus');
  assert.equal(fixture.timers.size, 0);
  await act(async () => fixture.renderer.unmount());
});
test('a workspace without sessions uses a ready provider and its default model', async () => {
  const fixture = await mount({ recent: false, providers: [
    { provider: 'disabled', enabled: false, status: 'ready' },
    { provider: 'available', enabled: true, status: 'ready', models: [{ id: 'other' }, { id: 'default', isDefault: true }] },
  ] }); let pending;
  await act(async () => { pending = fixture.ask('{}'); await Promise.resolve(); });
  assert.equal(fixture.creates[0].options.config.provider, 'available/default');
  await fixture.ready(); await pending;
  await act(async () => fixture.renderer.unmount());
});
test('no provider leaves the workspace unchanged and reports a useful error', async () => {
  const fixture = await mount({ recent: false });
  await assert.rejects(fixture.ask('{}'), { message: en.noAgentProvider });
  assert.equal(fixture.creates.length, 0);
  await act(async () => fixture.renderer.unmount());
});

test('opening the ready conversation does not wait for composer focus to complete', async () => {
  const fixture = await mount(); const stages = []; let pending, completed = false;
  await act(async () => { pending = fixture.ask('{}', (stage) => stages.push(stage)); pending.then(() => completed = true); await Promise.resolve(); });
  assert.deepEqual(stages, ['creatingAgent', 'attachingJson']);
  await fixture.ready(() => new Promise(() => {}));
  await Promise.resolve();
  assert.equal(completed, true);
  assert.deepEqual(stages, ['creatingAgent', 'attachingJson', 'openingAgent']);
  assert.equal(fixture.events[0][0], 'attach'); assert.equal(fixture.events[1][0], 'open');
  await act(async () => fixture.renderer.unmount());
});
test('provider lookup only runs on click when no existing session can supply its model', async () => {
  let resolveReadiness;
  const readiness = new Promise((resolve) => resolveReadiness = resolve);
  const fixture = await mount({ recent: false, readiness }); let pending;
  assert.equal(fixture.providerReads(), 0);
  await act(async () => { pending = fixture.ask('{}'); await Promise.resolve(); });
  assert.equal(fixture.providerReads(), 1);
  await act(async () => fixture.ask('{}'));
  assert.equal(fixture.providerReads(), 1);
  await act(async () => resolveReadiness({ entries: [{ provider: 'ready', enabled: true, status: 'ready', models: [{ id: 'default', isDefault: true }] }] }));
  await fixture.ready(); await pending;
  assert.equal(fixture.creates.length, 1);
  await act(async () => fixture.renderer.unmount());
});
