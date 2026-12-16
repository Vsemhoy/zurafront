import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';

const parser = unified().use(remarkParse).use(remarkGfm).use(remarkMath);
const maxChars = 800;
const maxLines = 10;

export function eventPreview(content, format) {
  const source = (content || '').replace(/\r\n?/g, '\n').trimEnd();
  const prefix = source.slice(0, maxChars).split('\n', maxLines).join('\n');
  if (prefix.length === source.length) return { text: source, truncated: false };
  if (format === 'code') return { text: '', truncated: true };

  let end = prefix.length;
  if (format !== 'text') {
    // Inspect the original document: a cut-off table header can look like plain text.
    const block = parser.parse(source).children.find(({ position }) =>
      position.start.offset < end && position.end.offset > end);
    if (block?.type === 'paragraph') {
      const inline = block.children.find(({ position }) =>
        position.start.offset < end && position.end.offset > end);
      if (inline && inline.type !== 'text') end = inline.position.start.offset;
    } else if (block) {
      end = block.position.start.offset;
    }
  }
  if (/[\uD800-\uDBFF]/.test(source[end - 1])) end--;
  return { text: source.slice(0, end).trimEnd(), truncated: true };
}

export function readOnDoubleClick(click, event, onOpen) {
  if (!click.target.closest('a,button,input,textarea,select,summary')) onOpen(event);
}
