import assert from 'node:assert/strict';
import test from 'node:test';
import { validateChatDiagram } from './mermaid.js';

test('ordinary flowcharts and sequences are allowed', () => {
  assert.equal(validateChatDiagram('flowchart LR\n A[Начало] --> B[Готово]'), 'flowchart LR\n A[Начало] --> B[Готово]');
  assert.doesNotThrow(() => validateChatDiagram('sequenceDiagram\n User->>AI: Привет'));
});
test('model output cannot override security, load external resources or register actions', () => {
  for (const source of ["%%{init: {'securityLevel':'loose'}}%%", '---\nconfig:\n securityLevel: loose\n---', 'flowchart LR\n A@{ img: "https://example.test/a" }', 'click A callback', 'graph LR\n A["url(//example.test)"]', 'a'.repeat(20001)]) {
    assert.throws(() => validateChatDiagram(source));
  }
});
