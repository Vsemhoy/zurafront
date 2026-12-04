import { apiRequest } from '../../api';
const base = (scope) => `/scopes/${scope}/chat`;
const write = async (path, method, data = {}) => (await apiRequest(path, { method, body: JSON.stringify(data) })).data;
export const chatApi = {
  options: async (scope) => (await apiRequest(`${base(scope)}/options`)).data,
  topics: (scope, params = {}) => apiRequest(`${base(scope)}/topics?${new URLSearchParams(params)}`),
  topic: async (scope, topic, before) => (await apiRequest(`${base(scope)}/topics/${topic}${before ? '?before=' + before : ''}`)).data,
  saveGroup: (scope, group, data) => write(`${base(scope)}/groups${group ? '/' + group : ''}`, group ? 'PATCH' : 'POST', data),
  createTopic: (scope, group, title = 'Новый диалог') => write(`${base(scope)}/groups/${group}/topics`, 'POST', { title }),
  updateTopic: (scope, topic, data) => write(`${base(scope)}/topics/${topic}`, 'PATCH', data),
  deleteTopic: (scope, topic) => write(`${base(scope)}/topics/${topic}`, 'DELETE'),
  send: (scope, topic, content, client_id) => write(`${base(scope)}/topics/${topic}/messages`, 'POST', { content, client_id }),
  stop: (scope, topic) => write(`${base(scope)}/topics/${topic}/stop`, 'POST'),
  retry: (scope, topic) => write(`${base(scope)}/topics/${topic}/retry`, 'POST'),
  stream: (scope, topic, message, signal) => apiRequest(`${base(scope)}/topics/${topic}/messages/${message}/stream`, { signal, responseType: 'response', headers: { Accept: 'text/event-stream' } }),
};

