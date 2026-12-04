import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { mathRemarkPlugins, mathRehypePlugins, normalizeMathDelimiters } from './markdownMath';
import 'katex/dist/katex.min.css';
import './MarkdownRenderer.css';

const components = {
    table: ({ children }) => <div className="markdown-table-scroll"><table>{children}</table></div>,
};

export default function MarkdownRenderer({ children, onLink, allowImages = true, codeBlock }) {
    const markdown = typeof children === 'string' ? children : String(children ?? '');
    if (!markdown) return <p className="markdown-renderer-empty">Пустой текстовый блок</p>;

    return <div className="markdown-renderer"><ReactMarkdown remarkPlugins={[remarkGfm, ...mathRemarkPlugins]} rehypePlugins={mathRehypePlugins} components={{ ...components, ...(codeBlock ? { pre: codeBlock } : {}), ...(!allowImages ? { img: ({ alt }) => <span>{alt ? `[Изображение: ${alt}]` : '[Изображение]'}</span> } : {}), ...(onLink ? { a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer" onClick={(event) => { if (onLink(href)) event.preventDefault(); }}>{children}</a> } : {}) }}>{normalizeMathDelimiters(markdown)}</ReactMarkdown></div>;
}
