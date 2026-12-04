export const boProfile = { name: 'БО', chat_title: 'БО · Чат', avatar: '/mascot-release.png', position: 'Chief Happiness Officer', description: 'Директор по хорошему настроению' };
export const neutralProfile = { name: 'Ассистент', chat_title: 'Чат', position: '', description: 'Нейтральный помощник', greeting: 'Задайте вопрос или опишите задачу. Помогу разобраться по существу.' };
export const neutralStatusText = { idle: '', queued: 'Ожидание ответа…', thinking: 'Обрабатываю запрос…', writing: 'Пишу ответ…', searching: 'Поиск в интернете…', http: 'Чтение данных…', compacting: 'Сокращаю контекст…', failed: 'Не удалось ответить', cancelled: 'Остановлено' };
export const profileForGroup = (group, profile = boProfile) => group?.bo_enabled === false ? neutralProfile : profile;

export function boState(message) {
  if (!message) return 'idle';
  if (message.status === 'failed') return 'failed';
  if (message.status === 'cancelled') return 'cancelled';
  if (message.status === 'completed') return 'idle';
  if (message.status === 'queued') return 'queued';
  if (message.status === 'compacting') return 'compacting';
  if (message.tool_runs?.some((run) => run.status === 'running' && run.method === 'SEARCH')) return 'searching';
  if (message.tool_runs?.some((run) => run.status === 'running')) return 'http';
  return message.content?.trim() ? 'writing' : 'thinking';
}

export const boStatusText = { idle: '', queued: 'БО ждёт своей очереди…', thinking: 'Картошка думает…', writing: 'БО пишет…', searching: 'БО ищет в интернете…', http: 'БО отправился за данными…', compacting: 'БО собирает заметки…', failed: 'БО не смог ответить', cancelled: 'БО остановился' };
