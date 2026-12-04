import test from 'node:test';
import assert from 'node:assert/strict';
import { boState } from './bo.js';

test('BO follows actual operation and stops animating cancelled/completed requests', () => {
  assert.equal(boState({ status: 'running', content: '' }), 'thinking');
  assert.equal(boState({ status: 'running', content: 'Привет' }), 'writing');
  for (const status of ['completed', 'cancelled', 'failed', 'compacting', 'queued']) {
    assert.equal(boState({ status, tool_runs: [{ status: 'running' }] }), status === 'completed' ? 'idle' : status);
  }
  assert.equal(boState({ status: 'running', tool_runs: [{ status: 'running' }] }), 'http');
});
