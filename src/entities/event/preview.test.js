import test from 'node:test';
import assert from 'node:assert/strict';
import { eventPreview } from './preview.js';

test('keeps complete Markdown blocks and cuts before a partial block', () => {
  const intro = 'Введение\n\n';
  for (const block of [
    '```mermaid\nflowchart LR\n' + 'A-->B\n'.repeat(9) + '```',
    '~~~~js\n' + 'x'.repeat(900) + '\n~~~~',
    '| a | b |\n|---|---|\n' + '| 1 | 2 |\n'.repeat(10),
    '> ```sh\n' + '> echo ok\n'.repeat(9) + '> ```',
    '$$\n' + 'a'.repeat(801) + '\n$$',
  ]) {
    assert.deepEqual(eventPreview(intro + block), { text: 'Введение', truncated: true });
  }
  const complete = '```mermaid\ngraph LR\nA-->B\n```\n\nA | B\n---|---\n1 | 2';
  assert.deepEqual(eventPreview(complete), { text: complete, truncated: false });
  assert.equal(eventPreview(complete + '\n\n' + 'a'.repeat(900)).text.startsWith(complete), true);
});

test('no partial first table, code document, inline link or split emoji', () => {
  assert.deepEqual(eventPreview('a|b\n---|---\n' + 'x|y\n'.repeat(11)), { text: '', truncated: true });
  assert.deepEqual(eventPreview('a'.repeat(801), 'code'), { text: '', truncated: true });
  assert.equal(eventPreview('read [docs](https://example.org/' + 'x'.repeat(801) + ')').text, 'read');
  assert.equal(eventPreview('a'.repeat(799) + '😄').text.length, 799);
});

test('limits plain text and prose to ten lines or 800 characters', () => {
  for (const format of ['text', 'markdown']) {
    assert.equal(eventPreview('line\r\n'.repeat(20), format).text.split('\n').length, 10);
    assert.equal(eventPreview('a'.repeat(801), format).text.length, 800);
    assert.equal(eventPreview('a'.repeat(800), format).truncated, false);
  }
});
