import { Children, createContext, useContext, useEffect, useRef, useState } from 'react';
import MarkdownRenderer from '../shared/ui/MarkdownRenderer';
import { renderChatDiagram } from '../entities/chat/mermaid';
import { prepareChatSvg } from '../entities/chat/svg';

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
function ImagePreview({ source, kind }) {
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const dialog = useRef(null);
  const label = kind === 'svg' ? 'Изображение SVG' : 'Диаграмма Mermaid';
  useEffect(() => {
    let active = true;
    let objectUrl;
    Promise.resolve().then(() => kind === 'svg' ? prepareChatSvg(source) : renderChatDiagram(source)).then((svg) => {
      if (!active) return;
      objectUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
      setResult(objectUrl);
    }).catch((e) => { if (active) setError(kind === 'svg' || e.message.includes('отключены') || e.message.includes('поддерживаются') || e.message.includes('большая') ? e.message : 'Не удалось построить схему. Проверьте синтаксис Mermaid.'); });
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [source, kind]);
  return <div className="chat-mermaid">
    {result && !error ? <><button className="chat-mermaid-image" title="Увеличить изображение" onClick={() => dialog.current?.showModal()}><img src={result} alt={label} onError={() => setError('Браузер не смог отобразить SVG. Исходный код сохранён ниже.')}/></button><div className="chat-diagram-actions"><button onClick={() => dialog.current?.showModal()}>Увеличить</button><a href={result} download={kind === 'svg' ? 'image.svg' : 'diagram.svg'}>Скачать SVG</a></div>
      <dialog ref={dialog} className="chat-diagram-modal" aria-label={label} onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}><header><b>{label}</b><button aria-label="Закрыть изображение" onClick={() => dialog.current.close()}>×</button></header><img src={result} alt={`${label}, увеличенное`}/></dialog></>
      : <small role="status">{error || 'Строю схему…'}</small>}
    <details open={!!error}><summary>Исходный код</summary><pre><code>{source}</code></pre></details>
  </div>;
}
