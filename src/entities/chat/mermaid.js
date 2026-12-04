export function validateChatDiagram(source) {
  if (source.length > 20000) throw new Error('Схема слишком большая для предпросмотра.');
  if (/%%\s*\{|^\s*---/m.test(source)) throw new Error('Встроенные настройки Mermaid в чате не поддерживаются.');
  if (/(?:https?|data|javascript|file|ftp):|\/\/|url\s*\(|@import|\bclick\s|\bimg\s*:/i.test(source)) {
    throw new Error('Внешние ресурсы и интерактивные команды в схемах отключены.');
  }
  return source;
}

let engine;
let sequence = 0;
export async function renderChatDiagram(source) {
  validateChatDiagram(source);
  engine ??= import('mermaid').then(({ default: mermaid }) => {
    mermaid.initialize({
      startOnLoad: false, securityLevel: 'strict', suppressErrorRendering: true,
      maxTextSize: 20000, maxEdges: 200, theme: 'neutral', htmlLabels: false,
      fontFamily: 'Arial, sans-serif', flowchart: { htmlLabels: false },
      secure: ['secure', 'securityLevel', 'startOnLoad', 'maxTextSize', 'maxEdges', 'suppressErrorRendering', 'htmlLabels', 'flowchart', 'dompurifyConfig'],
    });
    return mermaid;
  });
  const mermaid = await engine;
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-100000px;top:0;width:1200px;visibility:hidden;pointer-events:none';
  host.setAttribute('aria-hidden', 'true');
  document.body.appendChild(host);
  try {
    const { svg } = await mermaid.render(`chat-diagram-${++sequence}`, source, host);
    return svg;
  } finally { host.remove(); }
}
