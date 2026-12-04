import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';

export const mathRemarkPlugins = [remarkMath];
export const mathRehypePlugins = [[rehypeKatex, { trust: false, maxSize: 20, maxExpand: 1000, strict: 'ignore' }]];

// Models also use LaTeX delimiters. Preserve literal examples inside code.
export function normalizeMathDelimiters(markdown) {
  return markdown.replace(/(^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^ {0,3}\2[ \t]*(?=\r?$)|(?![\s\S])))|(`+)([^`]|(?!\3)`)*?\3|\\\[([\s\S]*?)\\\]|\\\(([^\n]*?)\\\)/gm,
    (match, fence, marker, ticks, code, display, inline) => {
      if (fence || ticks) return match;
      if (display !== undefined) return `\n\n$$\n${display.trim()}\n$$\n\n`;
      return `$${inline}$`;
    });
}
