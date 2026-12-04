export const activeReply = (message) => ['queued', 'running', 'compacting'].includes(message?.status);
export function createSseParser(onMessage) {
  let pending = '';
  return (chunk) => {
    pending += chunk.replace(/\r/g, '');
    let end;
    while ((end = pending.indexOf('\n\n')) !== -1) {
      const frame = pending.slice(0, end);
      pending = pending.slice(end + 2);
      if (frame.includes('event: denied')) throw new Error('Доступ к разговору изменился.');
      const data = frame.split('\n').filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trimStart()).join('\n');
      if (data) onMessage(JSON.parse(data));
    }
  };
}

