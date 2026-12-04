import assert from 'node:assert/strict';
import test from 'node:test';
import { validateSvgSource, validateSvgValue } from './svg.js';

test('SVG preflight rejects DTD, entities, processing instructions and oversized content', () => {
  for (const source of ['<!DOCTYPE svg><svg/>', '<!ENTITY x SYSTEM "file:///x">', '<?xml-stylesheet href="https://example.com"?><svg/>', 'x'.repeat(100001)]) {
    assert.throws(() => validateSvgSource(source));
  }
  assert.doesNotThrow(() => validateSvgSource('<?xml version="1.0"?><svg/>'));
});

test('SVG values allow local gradients and typography but reject external resources and CSS escapes', () => {
  for (const value of ['url(#gradient)', 'fill:url(#gradient);stroke:#fff', 'Arial, sans-serif', 'translate(10 20)', '#clip']) assert.doesNotThrow(() => validateSvgValue(value));
  for (const value of ['url(https://evil.test)', 'url(//evil.test)', 'u\\72l(foo)', '@import "evil"', 'expression(alert(1))', 'var(--remote)', 'u/**/rl(foo)', 'data:image/svg+xml,test']) assert.throws(() => validateSvgValue(value));
});
