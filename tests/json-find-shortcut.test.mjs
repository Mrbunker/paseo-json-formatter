import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

function setup() {
  const handlers = new Map(), registrations = [];
  const code = ts.transpileModule(readFileSync(new URL('../client/web.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const module = { exports: {} };
  vm.runInNewContext(code, { module, exports: module.exports,
    require: (id) => id === 'react-native' ? { Platform: { OS: 'web' } } : { FormatterError: Error },
    document: { addEventListener: (name, fn, capture) => { registrations.push(['add', name, capture]); handlers.set(name, fn); }, removeEventListener: (name, fn, capture) => { registrations.push(['remove', name, capture]); handlers.delete(name); } } });
  return { ...module.exports, handlers, registrations };
}
function root(target) {
  const handlers = new Map();
  return { handlers, visible: true, contains: (element) => element === target,
    getBoundingClientRect() { return { left: 0, top: 0, width: this.visible ? 400 : 0, height: 300 }; },
    addEventListener: (name, fn) => handlers.set(name, fn), removeEventListener: (name) => handlers.delete(name) };
}
test('document Undo uses Ctrl/Cmd+Z without intercepting search, request or other panels', () => {
  const adapter = setup();
  const field = { getAttribute: () => 'paseo-json-source' };
  const source = { closest: () => field }, other = { closest: () => ({ getAttribute: () => null }) };
  const panel = root(source); panel.contains = (target) => target === source || target === other;
  let undos = 0, prevented = 0;
  const stop = adapter.bindJsonUndoShortcut(panel, () => { undos++; return true; });
  const event = (target, options = {}) => ({ key: 'z', ctrlKey: true, target, preventDefault: () => prevented++, ...options });
  adapter.handlers.get('keydown')(event(source));
  adapter.handlers.get('keydown')(event(source, { ctrlKey: false, metaKey: true }));
  adapter.handlers.get('keydown')(event(other));
  adapter.handlers.get('keydown')(event({}));
  adapter.handlers.get('keydown')(event(source, { shiftKey: true }));
  assert.equal(undos, 2); assert.equal(prevented, 2);
  stop(); assert.equal(adapter.handlers.size, 0);
});
test('Cmd/Ctrl+Shift+Z routes to redo and leaves unrelated fields alone', () => {
  const adapter = setup();
  const source = { closest: () => ({ getAttribute: () => 'paseo-json-source' }) };
  const search = { closest: () => ({ getAttribute: () => null }) };
  const panel = root(source); panel.contains = (target) => target === source || target === search;
  let undos = 0, redos = 0, prevented = 0, available = true;
  const stop = adapter.bindJsonUndoShortcut(panel, () => { undos++; return true; }, () => { if (!available) return false; redos++; return true; });
  const key = (target, options = {}) => ({ key: 'Z', metaKey: true, shiftKey: true, target, preventDefault: () => prevented++, ...options });
  adapter.handlers.get('keydown')(key(source));
  adapter.handlers.get('keydown')(key(source, { metaKey: false, ctrlKey: true }));
  adapter.handlers.get('keydown')(key(search));
  adapter.handlers.get('keydown')(key({}));
  available = false; adapter.handlers.get('keydown')(key(source));
  assert.equal(undos, 0); assert.equal(redos, 2); assert.equal(prevented, 2);
  stop();
});
test('Cmd/Ctrl+F routes to the focused or last-used visible plugin panel and avoids external inputs', () => {
  const adapter = setup(); const leftTarget = {}, rightTarget = {};
  const left = root(leftTarget), right = root(rightTarget); let opens = [], prevented = 0;
  const stopLeft = adapter.bindJsonFindShortcut(left, () => { opens.push('left'); return true; });
  const stopRight = adapter.bindJsonFindShortcut(right, () => { opens.push('right'); return true; });
  const event = (target, options) => ({ key: 'f', target, ctrlKey: true, preventDefault: () => prevented++, ...options });
  adapter.handlers.get('keydown')(event(leftTarget, { metaKey: true })); assert.equal(opens.at(-1), 'left');
  right.handlers.get('pointerdown')();
  adapter.handlers.get('keydown')(event({})); assert.equal(opens.at(-1), 'right');
  right.visible = false;
  adapter.handlers.get('keydown')(event({})); assert.equal(opens.at(-1), 'left');
  const previous = opens.length;
  adapter.handlers.get('keydown')(event({ closest: () => ({}) })); assert.equal(opens.length, previous);
  adapter.handlers.get('keydown')(event(leftTarget, { shiftKey: true })); assert.equal(opens.length, previous);
  assert.equal(prevented, 3);
  stopLeft(); stopRight(); assert.equal(adapter.handlers.size, 0);
  assert.deepEqual(adapter.registrations, [['add', 'keydown', true], ['remove', 'keydown', true]]);
});
test('Enter, Shift+Enter and Escape in the search input trigger navigation and close', () => {
  const adapter = setup(); const input = root({}); let directions = [], closed = 0;
  const stop = adapter.bindJsonSearchKeys(input, (direction) => directions.push(direction), () => closed++);
  input.handlers.get('keydown')({ key: 'Enter', preventDefault() {} });
  input.handlers.get('keydown')({ key: 'Enter', shiftKey: true, preventDefault() {} });
  input.handlers.get('keydown')({ key: 'Escape', preventDefault() {} });
  assert.deepEqual(directions, [1, -1]); assert.equal(closed, 1);
  stop(); assert.equal(input.handlers.size, 0);
});

test('nested source pane owns Find regardless of registration order or bubbling focus events', () => {
  const adapter = setup(); const sourceTarget = {}, resultTarget = {};
  const parent = root(resultTarget), source = root(sourceTarget); let opened;
  parent.contains = (target) => target === source || target === sourceTarget || target === resultTarget;
  const stopSource = adapter.bindJsonFindShortcut(source, () => { opened = 'source'; return true; });
  const stopParent = adapter.bindJsonFindShortcut(parent, () => { opened = 'result'; return true; });
  const key = (target) => ({ key: 'f', metaKey: true, target, preventDefault() {} });
  adapter.handlers.get('keydown')(key(sourceTarget)); assert.equal(opened, 'source');
  source.handlers.get('pointerdown')({ target: sourceTarget }); parent.handlers.get('pointerdown')({ target: sourceTarget });
  adapter.handlers.get('keydown')(key({})); assert.equal(opened, 'source');
  adapter.handlers.get('keydown')(key(resultTarget)); assert.equal(opened, 'result');
  stopSource(); stopParent();
});
test('source selection scroll uses measured wrapped positions and preserves source text', () => {
  const code = ts.transpileModule(readFileSync(new URL('../client/web.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const module = { exports: {} }; let removed = 0, selection, focused = 0;
  const elements = (tag) => ({ style: {}, textContent: '', appendChild() {}, remove: () => removed++,
    getBoundingClientRect: () => ({ top: tag === 'span' ? 800 : 0, left: tag === 'span' ? -9700 : -10000, width: 360 }) });
  vm.runInNewContext(code, { module, exports: module.exports,
    require: (id) => id === 'react-native' ? { Platform: { OS: 'web' } } : { FormatterError: Error },
    window: { getComputedStyle: () => ({ lineHeight: '20px' }) },
    document: { createElement: elements, createTextNode: (text) => text, body: { appendChild() {} } } });
  const area = { value: 'raw foo', focus: () => focused++, setSelectionRange: (start, end) => selection = [start, end],
    clientHeight: 240, clientWidth: 360, getBoundingClientRect: () => ({ width: 360 }), getAttribute: () => null };
  module.exports.revealSourceMatch(area, 4, 7, true);
  assert.deepEqual(selection, [4, 7]); assert.equal(focused, 1);
  assert.equal(area.scrollTop, 720); assert.equal(area.scrollLeft, 180);
  assert.equal(area.value, 'raw foo'); assert.equal(removed, 1);
  module.exports.revealSourceMatch(area, 0, 3, false);
  assert.equal(focused, 1); assert.equal(removed, 2);
});

test('source editing keeps Enter for newlines while Escape still closes Find', () => {
  const adapter = setup(), input = root({}); let navigated = 0, closed = 0, prevented = 0;
  const stop = adapter.bindJsonSearchKeys(input, () => navigated++, () => closed++, false);
  input.handlers.get('keydown')({ key: 'Enter', preventDefault() { prevented++; } });
  assert.equal(navigated, 0); assert.equal(prevented, 0);
  input.handlers.get('keydown')({ key: 'Escape', preventDefault() { prevented++; } });
  assert.equal(closed, 1); assert.equal(prevented, 1);
  stop();
});
test('source highlight rectangles follow scroll and resize without a tall visible mirror', () => {
  const code = ts.transpileModule(readFileSync(new URL('../client/web.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const module = { exports: {} }; let resize, disconnected = 0, removed = 0, start, end, boxes;
  const area = { ...root({}), value: 'a'.repeat(100), clientWidth: 360, clientHeight: 240, scrollTop: 40, scrollLeft: 0, getAttribute: () => null };
  const mirror = { style: {}, appendChild() {}, remove() { removed++; }, getBoundingClientRect: () => ({ top: 20, left: 100, width: area.clientWidth * 2 }) };
  vm.runInNewContext(code, { module, exports: module.exports,
    require: (id) => id === 'react-native' ? { Platform: { OS: 'web' } } : { FormatterError: Error },
    window: { getComputedStyle: () => ({ fontFamily: 'monospace', lineHeight: '20px', paddingLeft: '16px', paddingTop: '12px' }) },
    document: { createElement: () => mirror, createTextNode: (text) => ({ text }), body: { appendChild() {} }, createRange: () => ({
      setStart(node, position) { start = position; }, setEnd(node, position) { end = position; },
      getClientRects: () => [{ left: 132, top: start === 0 ? 420 : 1020, width: (end - start) * 14, height: 28 }],
    }) },
    ResizeObserver: class { constructor(fn) { resize = fn; } observe() {} disconnect() { disconnected++; } } });
  const stop = module.exports.bindSourceHighlights(area, [{ start: 0, end: 2 }, { start: 50, end: 52 }], 1, (next) => boxes = next);
  assert.equal(mirror.style.width, '360px'); assert.equal(mirror.style.visibility, 'hidden');
  assert.equal(boxes.length, 1); assert.equal(boxes[0].x, 16); assert.equal(boxes[0].y, 160); assert.equal(boxes[0].height, 14);
  assert.equal(boxes[0].active, false);
  area.scrollTop = 400; area.handlers.get('scroll')();
  assert.equal(boxes.length, 1); assert.equal(boxes[0].y, 100); assert.equal(boxes[0].active, true);
  area.clientWidth = 280; resize(); assert.equal(mirror.style.width, '280px');
  stop(); assert.equal(area.handlers.size, 0); assert.equal(disconnected, 1); assert.equal(removed, 1);
});
