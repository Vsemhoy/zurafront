import { useState, useRef, useEffect } from 'react';
import { renderChatDiagram } from '../../entities/chat/mermaid';
import { prepareChatSvg } from '../../entities/chat/svg';

import './ImagePreview.css';

export function ImagePreview({ source, kind, compact = false }) {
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
  if (compact) return result && !error
    ? <img src={result} alt={label}/>
    : <small>{error ? 'Диаграмма Mermaid · откройте событие' : 'Строю схему…'}</small>;
  return <div className="chat-mermaid">
    {result && !error ? <><button className="chat-mermaid-image" title="Увеличить изображение" onClick={() => dialog.current?.showModal()}><img src={result} alt={label} onError={() => setError('Браузер не смог отобразить SVG. Исходный код сохранён ниже.')}/></button><div className="chat-diagram-actions"><button onClick={() => dialog.current?.showModal()}>Увеличить</button><a href={result} download={kind === 'svg' ? 'image.svg' : 'diagram.svg'}>Скачать SVG</a></div>
      <dialog ref={dialog} className="chat-diagram-modal" aria-label={label} onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}><header><b>{label}</b><button aria-label="Закрыть изображение" onClick={() => dialog.current.close()}>×</button></header><img src={result} alt={`${label}, увеличенное`}/></dialog></>
      : <small role="status">{error || 'Строю схему…'}</small>}
    <details open={!!error}><summary>Исходный код</summary><pre><code>{source}</code></pre></details>
  </div>;
}
