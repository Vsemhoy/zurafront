import { Children, createContext, useContext, useEffect, useRef, useState } from 'react';
import MarkdownRenderer from '../shared/ui/MarkdownRenderer';
import { ImagePreview } from '../shared/ui/ImagePreview';

const Streaming = createContext(false);
export default function ChatMarkdown({ children, streaming = false }) {
  return <Streaming.Provider value={streaming}><MarkdownRenderer allowImages={false} codeBlock={ChatCodeBlock}>{children}</MarkdownRenderer></Streaming.Provider>;
}
function ChatCodeBlock({ children }) {
  const code = Children.toArray(children)[0];
  const source = String(code?.props?.children ?? '').replace(/\n$/, '');
  const language = /language-([\w+-]+)/.exec(code?.props?.className ?? '')?.[1] || 'text';
  const streaming = useContext(Streaming);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async () => {
    try { await navigator.clipboard.writeText(source); setCopied(true); setCopyError(false); clearTimeout(timer.current); timer.current = setTimeout(() => setCopied(false), 2000); }
    catch { setCopyError(true); }
  };
  const isDiagram = language.toLowerCase() === 'mermaid';
  const isSvg = language.toLowerCase() === 'svg';
  return <section className="chat-code-block"><header><span>{language}</span><button type="button" onClick={copy}>{copied ? 'Скопировано' : 'Копировать код'}</button></header>
    {copyError && <small role="status">Не удалось скопировать. Выделите код вручную.</small>}
    {(isDiagram || isSvg) && !streaming ? <ImagePreview key={`${language}:${source}`} source={source} kind={isSvg ? 'svg' : 'mermaid'}/> : <pre><code className={`language-${language}`}>{source}</code></pre>}
    {(isDiagram || isSvg) && streaming && <small>Превью появится после завершения ответа.</small>}
  </section>;
}
