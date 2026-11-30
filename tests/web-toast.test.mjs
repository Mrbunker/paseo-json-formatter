import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createToastApi } from '../web/toast.ts';

test('web toasts follow Paseo information, error and custom duration defaults', () => {
  const notices = [], toast = createToastApi((notice) => notices.push(notice));
  toast.show('Empty clipboard', { variant: 'info' });
  assert.deepEqual(notices.at(-1), { message: 'Empty clipboard', variant: 'info', durationMs: 2200 });
  toast.error('Read failed');
  assert.deepEqual(notices.at(-1), { message: 'Read failed', variant: 'error', durationMs: 3200 });
  toast.show('Custom', { durationMs: 1000 });
  assert.equal(notices.at(-1).durationMs, 1000);
});
test('repeating the same toast publishes a new notice to restart its timer; empty messages are ignored', () => {
  const notices = [], toast = createToastApi((notice) => notices.push(notice));
  toast.show('Same message'); toast.show('Same message');
  assert.equal(notices.length, 2); assert.notEqual(notices[0], notices[1]);
  toast.show(''); toast.error('');
  assert.equal(notices.length, 2);
});
