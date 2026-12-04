import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import Markdown from 'react-markdown';
import { mathRemarkPlugins, mathRehypePlugins, normalizeMathDelimiters } from './markdownMath.js';

const render = (text) => renderToStaticMarkup(createElement(Markdown, {
  remarkPlugins: mathRemarkPlugins, rehypePlugins: mathRehypePlugins,
}, normalizeMathDelimiters(text)));

test('renders inline, display and model LaTeX delimiters', () => {
  for (const source of ['$E=mc^2$', '$$\n\\frac{1}{2}\n$$', String.raw`\(E=mc^2\)`, String.raw`\[\frac{1}{2}\]`]) {
    assert.match(render(source), /class="katex"/);
  }
  assert.match(render(String.raw`\[x^2\]`), /katex-display/);
});

test('keeps fenced/inline examples and incomplete streamed formulas literal', () => {
  for (const source of ['`\\(x\\)`', '```js\n\\[x\\]\n```', '~~~text\n\\[x\\]\n~~~', '```js\n\\[x\\]', String.raw`\[x`]) {
    assert.equal(normalizeMathDelimiters(source), source);
    assert.doesNotMatch(render(source), /class="katex"/);
  }
});

test('invalid math stays readable; math cannot load external images or links', () => {
  assert.match(render('$\\frac{$'), /katex-error/);
  assert.doesNotMatch(render(String.raw`$\includegraphics{https://example.com/a.png}$`), /<img/);
  assert.doesNotMatch(render(String.raw`$\href{https://example.com}{click}$`), /<a /);
});
