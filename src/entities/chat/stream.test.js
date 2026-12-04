import assert from 'node:assert/strict';
import test from 'node:test';
import { createSseParser, activeReply } from './stream.js';

test('SSE handles split frames, keepalives and multiple updates', () => {
  const messages = [];
  const parse = createSseParser((message) => messages.push(message));
  parse(': keepalive\r\n\r\ndata: {"id":1,"content":"При');
  parse('вет"}\r');
  parse('\n\r\ndata: {"id":1,"content":"Привет!"}\n\n');
  assert.deepEqual(messages, [{ id: 1, content: 'Привет' }, { id: 1, content: 'Привет!' }]);
});

test('revoked streaming access stops processing', () => {
  let called = false;
  const parse = createSseParser(() => { called = true; });
  assert.throws(() => parse('event: denied\ndata: {}\n\n'), /Доступ/);
  assert.equal(called, false);
});

test('terminal replies stop reconnecting', () => {
  for (const status of ['completed', 'failed', 'cancelled']) assert.equal(activeReply({ status }), false);
  for (const status of ['queued', 'compacting', 'running']) assert.equal(activeReply({ status }), true);
});
