import { useEffect, useRef, useState } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { IconMessageCircle, IconPlus, IconCornerDownLeft, IconSend, IconPlayerStop, IconSettings, IconArrowLeft, IconPencil, IconArchive, IconArchiveOff, IconFolder, IconChevronRight, IconFolderSymlink, IconTrash } from '@tabler/icons-react';
import { useWorkspace } from '../app/workspace';
import { moduleEnabled } from '../entities/scope/modules';
import { chatApi } from '../entities/chat/api';
import { activeReply, createSseParser } from '../entities/chat/stream';
import ChatMarkdown from './ChatMarkdown';
import BoAvatar from './BoAvatar';
import { boProfile, boState, boStatusText, neutralStatusText, profileForGroup } from '../entities/chat/bo';
import './ChatPage.css';

const date = (value) => new Date(value).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
const draftKey = (scope, topic) => `zuratax-chat-draft:${scope}:${topic}`;
function useOptions(scope) { return useQuery({ queryKey: ['chat-options', scope], queryFn: () => chatApi.options(scope) }); }

export function ChatHomePage() {
  const { activeScope } = useWorkspace();
  if (!activeScope) return <main className="chat-state">Выберите скоуп.</main>;
  if (!moduleEnabled(activeScope, 'chat')) return <main className="chat-state"><h1>{activeScope.name}</h1><p>БО · Чат отключён владельцем скоупа.</p><Link to="/projects">Открыть проекты</Link></main>;
  return <ChatHome key={activeScope.id} scope={activeScope}/>;
}
function ChatHome({ scope }) {
  const navigate = useNavigate();
  const options = useOptions(scope.id);
  const inbox = options.data?.groups.find((group) => group.is_inbox);
  const neutral = inbox?.bo_enabled === false;
  const profile = profileForGroup(inbox, options.data?.assistant || boProfile);
  const recent = useQuery({ queryKey: ['chat-topics', scope.id, 'home'], queryFn: () => chatApi.topics(scope.id) });
  const start = useMutation({ mutationFn: async (text) => {
    const inbox = options.data.groups.find((group) => group.is_inbox);
    const topic = await chatApi.createTopic(scope.id, inbox.id, text.slice(0, 100));
    sessionStorage.setItem(draftKey(scope.id, topic.id), text);
    const attempt = { text, id: crypto.randomUUID() };
    sessionStorage.setItem(draftKey(scope.id, topic.id) + ':attempt', JSON.stringify(attempt));
    try { await chatApi.send(scope.id, topic.id, text, attempt.id); sessionStorage.removeItem(draftKey(scope.id, topic.id)); sessionStorage.removeItem(draftKey(scope.id, topic.id) + ':attempt'); }
    finally { navigate(`/chat/${topic.id}`); }
  } });
  if (options.error) return <main className="chat-state" role="alert">{options.error.message}</main>;
  return <main className="chat-home">
    <header><span className="chat-eyebrow">{scope.name} · Личное пространство</span><div className="bo-home-identity">{neutral ? <IconMessageCircle size={44}/> : <BoAvatar profile={profile} large state={start.isPending ? 'queued' : 'idle'}/>}<div><h1>{profile.chat_title}</h1><p>{profile.description}<small>{profile.position}</small></p></div></div><p>{profile.greeting || 'Я БО. Разберёмся в задаче, посчитаем бабки или просто поболтаем. Чем займёмся?'}</p><small className="bo-connection">{options.data ? options.data.configured ? neutral ? 'Готов к работе' : 'БО ждёт вопроса' : 'Подключение не настроено' : 'Загружаю подключение…'}</small></header>
    <ChatComposer onSend={(text) => start.mutateAsync(text)} disabled={!options.data?.configured || start.isPending} placeholder="Спросите, обсудите идею или опишите задачу…" storageKey={draftKey(scope.id, 'home')}/>
    {options.data && !options.data.configured && <p role="status">Нужно настроить подключение модели на сервере.</p>}
    <p className="chat-hint">Новый диалог появится без группы. Его можно переместить позже.</p>
    <div className="chat-home-grid"><section><div className="chat-section-title"><h2>Последние диалоги</h2><Link to="/chat">Все диалоги →</Link></div>
      {recent.error && <p role="alert">{recent.error.message}</p>}
      <div className="chat-recent">{recent.data?.data.slice(0, 10).map((topic) => <Link key={topic.id} to={`/chat/${topic.id}`}><IconMessageCircle size={18}/><span><b>{topic.title}</b><small>{options.data?.groups.find((group) => group.id === topic.chat_group_id)?.title}</small></span><time>{date(topic.updated_at)}</time></Link>)}</div>
      {recent.data?.data.length === 0 && <p className="chat-hint">Здесь появятся ваши разговоры.</p>}
    </section><section><div className="chat-section-title"><h2>Группы</h2><Link to="/chat?new_group=1" aria-label="Создать группу"><IconPlus size={18}/></Link></div>
      <div className="chat-home-groups">{options.data?.groups.map((group) => <Link key={group.id} to={`/chat?group=${group.id}`}><span>{group.title}</span><small>{group.topics_count}</small></Link>)}</div>
    </section></div>
  </main>;
}
export function ChatPage() {
  const { activeScope } = useWorkspace();
  const { topicId } = useParams();
  if (!activeScope) return <main className="chat-state">Выберите скоуп.</main>;
  return <ChatWorkspace key={activeScope.id} scope={activeScope} topicId={topicId}/>;
}
function ChatWorkspace({ scope, topicId }) {
  const options = useOptions(scope.id);
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const cache = useQueryClient();
  const [editing, setEditing] = useState(null);
  const [moving, setMoving] = useState(null);
  const [destination, setDestination] = useState('');
  const [error, setError] = useState('');
  const groupId = params.get('group') || '';
  const archived = params.get('archived') === '1';
  const currentTopic = useQuery({ queryKey: ['chat-topic', scope.id, topicId], queryFn: () => chatApi.topic(scope.id, topicId), enabled: !!topicId });
  const selectedGroup = options.data?.groups.find((group) => group.id === (topicId ? currentTopic.data?.topic.chat_group_id : groupId));
  const neutral = selectedGroup?.bo_enabled === false;
  const profile = profileForGroup(selectedGroup, options.data?.assistant || boProfile);
  const refresh = () => { void cache.invalidateQueries({ queryKey: ['chat-options', scope.id] }); void cache.invalidateQueries({ queryKey: ['chat-topics', scope.id] }); };
  const move = useMutation({ mutationFn: () => chatApi.updateTopic(scope.id, moving.id, { chat_group_id: destination }), onSuccess: (topic) => { setMoving(null); setError(''); refresh(); void cache.invalidateQueries({ queryKey: ['chat-topic', scope.id, topic.id] }); navigate(`/chat/${topic.id}?group=${topic.chat_group_id}${topic.is_archived ? '&archived=1' : ''}`); }, onError: (e) => setError(e.message) });
  const create = useMutation({ mutationFn: (targetGroup) => chatApi.createTopic(scope.id, targetGroup || selectedGroup?.id || options.data.groups.find((group) => group.is_inbox).id),
    onSuccess: (topic) => { setEditing(null); setMoving(null); setError(''); refresh(); navigate(`/chat/${topic.id}?group=${topic.chat_group_id}`); }, onError: (e) => setError(e.message) });
  const editor = editing || (params.get('new_group') === '1' ? {} : null);
  const closeEditor = () => { setEditing(null); if (params.has('new_group')) { const next = new URLSearchParams(params); next.delete('new_group'); setParams(next, { replace: true }); } };
  return <main className={`chat-layout ${topicId ? 'chat-layout--conversation' : ''}`}>
    <aside className="chat-sidebar"><div className="chat-section-title"><Link className="bo-sidebar-brand" to="/chat">{neutral ? <IconMessageCircle size={24}/> : <BoAvatar profile={profile}/>}<h1>{profile.chat_title}</h1></Link><button title="Новый диалог" onClick={() => create.mutate()} disabled={!options.data || create.isPending}><IconPlus size={18}/></button></div>
      {options.error && <p role="alert">{options.error.message}</p>}
      <div className="chat-sidebar-actions"><button onClick={() => setEditing({})}><IconPlus size={15}/> Группа</button><label><input type="checkbox" checked={archived} onChange={(e) => { const next = new URLSearchParams(params); if (e.target.checked) next.set('archived', '1'); else next.delete('archived'); setParams(next); }}/> Архив</label></div>
      {error && <p role="alert">{error}</p>}
      <nav className="chat-group-tree" aria-label="Группы и диалоги">{options.data?.groups.map((group) => <ChatGroupBranch key={`${group.id}:${archived}`} scope={scope.id} group={group} archived={archived} topicId={topicId} selected={selectedGroup?.id === group.id} onCreate={() => create.mutate(group.id)} creating={create.isPending} onEdit={() => setEditing(group)} onMove={(topic) => { setError(''); setMoving(topic); setDestination(topic.chat_group_id); }}/>)}</nav>
      {moving && options.data && <form className="chat-move-form" onSubmit={(e) => { e.preventDefault(); move.mutate(); }}><strong>Переместить диалог</strong><small>{moving.title}</small><label>В группу<select aria-label="Группа назначения" value={destination} disabled={move.isPending} onChange={(e) => setDestination(e.target.value)}>{options.data.groups.map((group) => <option key={group.id} value={group.id}>{group.title}</option>)}</select></label><p>История сохранится. Контекст начнётся заново с правилами новой группы.</p><div><button disabled={move.isPending || destination === moving.chat_group_id}>Переместить</button><button type="button" disabled={move.isPending} onClick={() => setMoving(null)}>Отмена</button></div></form>}
    </aside>
    <section className="chat-main">
      {editor && options.data ? <GroupEditor key={editor.id || 'new'} scope={scope.id} initial={editor} options={options.data} onClose={closeEditor} onSaved={(group) => { closeEditor(); refresh(); navigate(`/chat?group=${group.id}`); }}/>
        : topicId && options.data ? <Conversation key={topicId} scope={scope.id} topicId={topicId} options={options.data} refresh={refresh}/>
        : <div className="chat-empty">{neutral ? <IconMessageCircle size={44}/> : <BoAvatar profile={profile} large/>}<h2>{neutral ? 'Нейтральный чат' : 'БО на месте'}</h2><p>Откройте диалог или начните новый.</p><button disabled={!options.data || create.isPending} onClick={() => create.mutate()}>Новый диалог</button><p className="chat-hint">Личные разговоры. Поиск и чтение данных ограничены вашими правами и настройками группы.</p></div>}
    </section>
  </main>;
}
function ChatGroupBranch({ scope, group, archived, topicId, selected, onCreate, creating, onEdit, onMove }) {
  const storageKey = `zuratax-chat-tree:${scope}:${group.id}`;
  const [open, setOpen] = useState(() => {
    try { return selected || localStorage.getItem(storageKey) !== 'closed'; } catch { return true; }
  });
  const selection = selected ? topicId || group.id : null;
  const [previousSelection, setPreviousSelection] = useState(selection);
  if (selection !== previousSelection) {
    setPreviousSelection(selection);
    if (selection) setOpen(true);
  }
  const topics = useInfiniteQuery({
    queryKey: ['chat-topics', scope, 'tree', group.id, archived],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => chatApi.topics(scope, { group_id: group.id, archived: archived ? '1' : '0', page: pageParam }),
    getNextPageParam: (last) => last.current_page < last.last_page ? last.current_page + 1 : undefined,
    enabled: open,
  });
  const rows = topics.data?.pages.flatMap((page) => page.data) || [];
  const title = group.is_inbox ? 'Без группы' : group.title;
  return <section className="chat-tree-branch">
    <div className="chat-tree-heading">
      <button className="chat-tree-toggle" aria-expanded={open} aria-controls={`chat-group-${group.id}`} title={title} onClick={() => { const next = !open; setOpen(next); try { localStorage.setItem(storageKey, next ? 'open' : 'closed'); } catch { /* Storage may be unavailable. */ } }}><IconChevronRight size={13} className={open ? 'is-open' : ''}/><IconFolder size={16}/><span>{title}</span></button>
      <button className="chat-tree-action" title={`Настройки: ${title}`} aria-label={`Настройки: ${title}`} onClick={onEdit}><IconSettings size={14}/></button>
      <button className="chat-tree-action chat-tree-create" title={`Новый диалог: ${title}`} aria-label={`Новый диалог: ${title}`} disabled={creating} onClick={onCreate}><IconPlus size={17}/></button>
    </div>
    <div id={`chat-group-${group.id}`} className="chat-tree-topics" hidden={!open}>
      {topics.isPending && <p className="chat-hint">Загрузка…</p>}
      {topics.error && <p role="alert">{topics.error.message} <button onClick={() => topics.refetch()}>Повторить</button></p>}
      {!topics.isPending && !topics.error && !rows.length && <p className="chat-hint">Нет диалогов</p>}
      {rows.map((topic) => <div className="chat-topic-row" key={topic.id}><Link aria-current={topic.id === topicId ? 'page' : undefined} to={`/chat/${topic.id}?group=${group.id}${archived ? '&archived=1' : ''}`}><span title={topic.title}>{topic.title}</span></Link><button title="Переместить диалог" aria-label={`Переместить диалог: ${topic.title}`} onClick={() => onMove(topic)}><IconFolderSymlink size={15}/></button></div>)}
      {topics.hasNextPage && <button className="chat-tree-more" disabled={topics.isFetchingNextPage} onClick={() => topics.fetchNextPage()}>{topics.isFetchingNextPage ? 'Загрузка…' : 'Показать ещё'}</button>}
    </div>
  </section>;
}
function GroupEditor({ scope, initial, options, onClose, onSaved }) {
  const [form, setForm] = useState({ title: '', instructions: '', project_id: null, sources: null, web_enabled: true, bo_enabled: true, ...initial, http_rules: initial.http_rules || [] });
  const save = useMutation({ mutationFn: () => chatApi.saveGroup(scope, initial.id, { ...(!initial.is_inbox ? { title: form.title, instructions: form.instructions || null, project_id: form.project_id || null, sources: form.sources, http_rules: form.http_rules } : {}), web_enabled: form.web_enabled, bo_enabled: form.bo_enabled, ...(initial.id ? { revision: initial.revision } : {}) }), onSuccess: onSaved });
  const setRule = (index, change) => setForm({ ...form, http_rules: form.http_rules.map((rule, i) => i === index ? { ...rule, ...change } : rule) });
  return <form className="chat-group-editor" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}><h2>{initial.id ? 'Настройки группы' : 'Новая группа'}</h2><p className="chat-hint">Группа и её диалоги видны только вам.</p>
    <fieldset className="chat-web-settings"><legend>Помощник</legend><label className="chat-check"><input type="checkbox" checked={form.bo_enabled !== false} onChange={(e) => setForm({ ...form, bo_enabled: e.target.checked })}/>БО — характер и маскот</label><small>{form.bo_enabled !== false ? 'Дружелюбная картошка с инженерным складом ума.' : 'Нейтральный ассистент: спокойно, по делу, без маскота и анимаций.'} Переписка, контекст и доступ к инструментам сохраняются.</small></fieldset>
    <fieldset className="chat-web-settings"><legend>Интернет</legend><label className="chat-check"><input type="checkbox" checked={!!form.web_enabled} onChange={(e) => setForm({ ...form, web_enabled: e.target.checked })}/>Поиск в интернете и чтение публичных страниц</label><small>Помощник отправляет поисковые запросы в SearXNG и читает сайты без авторизации. Это не даёт прав на изменение данных. Отключение начинает новый контекст, сохраняя историю.</small>{!options.search_configured && <p>Поисковый сервис пока не настроен. Чтение ссылок доступно.</p>}</fieldset>
    {!initial.is_inbox && <>
    <label>Название<input required maxLength={160} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })}/></label>
    <label>Инструкции для модели<textarea maxLength={2000} rows={5} value={form.instructions || ''} onChange={(e) => setForm({ ...form, instructions: e.target.value })}/></label>
    <label>Область поиска<select value={form.project_id || ''} onChange={(e) => setForm({ ...form, project_id: e.target.value || null })}><option value="">Всё доступное мне в скоупе</option>{options.projects.map((project) => <option key={project.id} value={project.id}>{project.title}</option>)}</select></label>
    <fieldset><legend>Разделы для поиска</legend><label className="chat-check"><input type="checkbox" checked={form.sources === null} onChange={(e) => setForm({ ...form, sources: e.target.checked ? null : ['books'] })}/>Все доступные разделы</label>
      {form.sources !== null && <div className="chat-source-grid">{Object.entries(options.sources).map(([id, source]) => <label className="chat-check" key={id}><input type="checkbox" checked={form.sources.includes(id)} onChange={(e) => setForm({ ...form, sources: e.target.checked ? [...form.sources, id] : form.sources.filter((s) => s !== id) })}/>{source.label}</label>)}</div>}
    </fieldset><p className="chat-hint">Поиск и чтение записей доступны в выбранных разделах. Доступ всегда ограничен вашими правами. Изменение проекта или разделов начинает новый контекст в диалогах, сохраняя переписку.</p>
    <fieldset className="chat-http-rules"><legend>HTTP-инструмент</legend>
      <small>Разрешённый сервер и путь, например https://dev.example.com/api. Без адресов инструмент выключен. POST может менять данные на выбранном сервере.</small>
      {form.http_rules.map((rule, index) => <div className="chat-http-rule" key={index}>
        <input aria-label={`Разрешённый адрес ${index + 1}`} type="url" required maxLength={2048} placeholder="https://dev.example.com/api" value={rule.url} onChange={(e) => setRule(index, { url: e.target.value })}/>
        <div>{['GET', 'HEAD', 'POST'].map((method) => <label className="chat-check" key={method}><input type="checkbox" checked={rule.methods.includes(method)} onChange={(e) => setRule(index, { methods: e.target.checked ? [...rule.methods, method] : rule.methods.filter((m) => m !== method) })}/>{method}</label>)}
          <button type="button" aria-label={`Удалить адрес ${index + 1}`} onClick={() => setForm({ ...form, http_rules: form.http_rules.filter((_, i) => i !== index) })}>Удалить</button></div>
      </div>)}
      <button type="button" disabled={form.http_rules.length >= 10} onClick={() => setForm({ ...form, http_rules: [...form.http_rules, { url: '', methods: ['GET', 'HEAD'] }] })}>Добавить адрес</button>
      <small>Только публичные IPv4-серверы. Внутренние адреса, Zuratax API и автоматические редиректы закрыты. Куки и авторизация не передаются.</small>
    </fieldset>
    </>}
    {save.error && <p role="alert">{save.error.message}</p>}<div className="chat-sidebar-actions"><button type="submit" disabled={save.isPending || form.sources?.length === 0 || form.http_rules.some((rule) => !rule.methods.length)}>Сохранить</button><button type="button" onClick={onClose}>Отменить</button></div>
  </form>;
}
function Conversation({ scope, topicId, options, refresh }) {
  const navigate = useNavigate();
  const cache = useQueryClient();
  const key = ['chat-topic', scope, topicId];
  const query = useQuery({ queryKey: key, queryFn: () => chatApi.topic(scope, topicId), refetchInterval: 10000 });
  const [older, setOlder] = useState([]);
  const [hasOlder, setHasOlder] = useState(null);
  const [error, setError] = useState('');
  const [streamError, setStreamError] = useState('');
  const [rename, setRename] = useState(false);
  const [title, setTitle] = useState('');
  const end = useRef(null);
  const following = useRef(true);
  const topic = query.data?.topic;
  const messages = [...older, ...(query.data?.messages || [])].filter((message, index, list) => list.findIndex((m) => m.id === message.id) === index);
  const active = query.data?.messages.find(activeReply);
  const last = messages.at(-1);
  const reload = () => { void cache.invalidateQueries({ queryKey: key }); refresh(); };
  useEffect(() => {
    if (!active?.id) return;
    const controller = new AbortController();
    let timer;
    const connect = async () => {
      try {
        const response = await chatApi.stream(scope, topicId, active.id, controller.signal);
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        const parse = createSseParser((message) => {
          cache.setQueryData(['chat-topic', scope, topicId], (old) => old ? { ...old, messages: old.messages.map((item) => item.id === message.id ? message : item) } : old);
          if (!activeReply(message)) void cache.invalidateQueries({ queryKey: ['chat-topic', scope, topicId] });
        });
        setStreamError('');
        while (!controller.signal.aborted) {
          const { value, done } = await reader.read();
          if (done) break;
          parse(decoder.decode(value, { stream: true }));
        }
      } catch (e) { if (!controller.signal.aborted) setStreamError(e.message); }
      if (!controller.signal.aborted) timer = setTimeout(connect, 1500);
    };
    void connect();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [scope, topicId, active?.id, cache]);
  useEffect(() => { if (following.current) end.current?.scrollIntoView({ block: 'nearest' }); }, [last?.content, last?.status]);
  const change = useMutation({ mutationFn: (data) => chatApi.updateTopic(scope, topicId, data), onSuccess: (updated, variables) => { setRename(false); reload(); if (variables.chat_group_id) navigate(`/chat/${topicId}?group=${updated.chat_group_id}${updated.is_archived ? '&archived=1' : ''}`); }, onError: (e) => setError(e.message) });
  const remove = useMutation({ mutationFn: () => chatApi.deleteTopic(scope, topicId), onSuccess: () => {
    sessionStorage.removeItem(draftKey(scope, topicId));
    sessionStorage.removeItem(draftKey(scope, topicId) + ':attempt');
    navigate('/chat', { replace: true });
    cache.removeQueries({ queryKey: ['chat-topic', scope, topicId] });
    refresh();
  }, onError: (e) => setError(e.message) });
  const stop = useMutation({ mutationFn: () => chatApi.stop(scope, topicId), onSuccess: reload, onError: (e) => setError(e.message) });
  const retry = useMutation({ mutationFn: () => chatApi.retry(scope, topicId), onSuccess: reload, onError: (e) => setError(e.message) });
  const attempt = useRef(JSON.parse(sessionStorage.getItem(draftKey(scope, topicId) + ':attempt') || 'null'));
  const send = async (text) => {
    if (!attempt.current || attempt.current.text !== text) attempt.current = { text, id: crypto.randomUUID() };
    sessionStorage.setItem(draftKey(scope, topicId) + ':attempt', JSON.stringify(attempt.current));
    await chatApi.send(scope, topicId, text, attempt.current.id);
    sessionStorage.removeItem(draftKey(scope, topicId) + ':attempt');
    attempt.current = null;
    following.current = true;
    reload();
  };
  if (query.error) return <div className="chat-state" role="alert">{query.error.message}</div>;
  if (!topic) return <div className="chat-state">Загружаю диалог…</div>;
  const group = options.groups.find((item) => item.id === topic.chat_group_id);
  const neutral = group?.bo_enabled === false;
  const profile = profileForGroup(group, options.assistant || boProfile);
  const statuses = neutral ? neutralStatusText : boStatusText;
  return <><header className="chat-conversation-header"><Link className="chat-mobile-back" to="/chat" title="Все диалоги"><IconArrowLeft size={18}/></Link><div><h2 title={topic.title}>{topic.title}</h2></div>
    <button disabled={!!active} title="Переименовать" aria-label="Переименовать" onClick={() => { setTitle(topic.title); setRename(!rename); }}><IconPencil size={16}/></button>
    <select aria-label="Переместить в группу" title="При переносе история останется, контекст начнётся заново" disabled={!!active || change.isPending} value={topic.chat_group_id} onChange={(e) => change.mutate({ chat_group_id: e.target.value })}>{options.groups.map((group) => <option value={group.id} key={group.id}>{group.title}</option>)}</select>
    <button disabled={!!active || change.isPending} title={topic.is_archived ? 'Из архива' : 'В архив'} aria-label={topic.is_archived ? 'Из архива' : 'В архив'} onClick={() => change.mutate({ is_archived: !topic.is_archived })}>{topic.is_archived ? <IconArchiveOff size={16}/> : <IconArchive size={16}/>}</button>
    <button disabled={!!active || remove.isPending || change.isPending} title="Удалить диалог" aria-label="Удалить диалог" onClick={() => { if (window.confirm(`Удалить диалог «${topic.title}» и всю его историю? Это действие нельзя отменить.`)) remove.mutate(); }}><IconTrash size={16}/></button>
  </header>
    {rename && <form className="chat-rename" onSubmit={(e) => { e.preventDefault(); change.mutate({ title }); }}><input aria-label="Название диалога" required maxLength={160} value={title} onChange={(e) => setTitle(e.target.value)}/><button disabled={change.isPending}>Сохранить</button><button type="button" onClick={() => setRename(false)}>Отменить</button></form>}
    {error && <p role="alert" className="chat-error">{error}</p>}
    <div className="chat-transcript" onScroll={(e) => { const el = e.currentTarget; following.current = el.scrollHeight - el.scrollTop - el.clientHeight < 100; }}>
      {(hasOlder ?? query.data.has_more) && <button onClick={async () => { try { const data = await chatApi.topic(scope, topicId, messages[0].id); setOlder([...data.messages, ...older]); setHasOlder(data.has_more); } catch (e) { setError(e.message); } }}>Предыдущие сообщения</button>}
      {topic.context_start_id > 0 && <p className="chat-context-note">Ограничения группы изменились. Старые сообщения сохранены, но не отправляются модели.</p>}
      {query.data.summary && <details className="chat-context-note"><summary>Контекст сокращён · история сохранена</summary><ChatMarkdown>{query.data.summary.content}</ChatMarkdown></details>}
      {!messages.length && <div className="chat-empty"><h2>Новый разговор</h2><p>Задайте первый вопрос.</p></div>}
      {messages.map((message) => <article className={`chat-message chat-message--${message.role}`} key={message.id}><div className="chat-message-label"><span className="bo-message-identity" title={message.role === 'assistant' ? `${profile.position || profile.name} · Модель: ${topic.model}` : undefined}>{message.role === 'assistant' && !neutral && <BoAvatar profile={profile} state={message.id === last?.id ? boState(message) : 'idle'}/>}{message.role === 'user' ? 'Вы' : profile.name}</span><time>{new Date(message.created_at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</time></div>
        {message.content && <ChatMarkdown streaming={activeReply(message)}>{message.content}</ChatMarkdown>}
        {message.tool_runs?.map((run) => <details className="chat-http-result" key={run.id}><summary><b>{run.method === 'ZTSEARCH' ? 'Поиск в Zuratax' : run.method === 'ZTREAD' ? 'Чтение Zuratax' : run.method === 'SEARCH' ? 'Поиск' : run.method === 'FETCH' ? 'Чтение' : run.method}</b> <span>{run.url}</span> <strong>{run.result?.status_code || (run.status === 'running' ? 'Запрос…' : run.status === 'failed' ? 'Ошибка' : 'Результат')}</strong></summary>
          {run.result?.elapsed_ms != null && <small>{run.result.elapsed_ms} мс</small>}
          {run.result?.reused && <p>Показан предыдущий результат. Повторный POST не отправлялся.</p>}
          {run.result?.error && <p role="status">{run.result.error}</p>}
          {run.result?.outcome_unknown && <p>Сервер мог принять POST. Проверьте результат перед новым запросом.</p>}
          {run.result?.headers && <pre>{Object.entries(run.result.headers).map(([name, value]) => `${name}: ${value}`).join('\n')}</pre>}
          {run.result?.body && <pre>{run.result.body}</pre>}
          {run.result?.document && <pre>{run.result.document}</pre>}
          {run.result?.href && <p><Link to={run.result.href}>Открыть запись</Link></p>}
          {(run.result?.next_page || run.result?.next_offset != null) && <small>Показана часть данных. Можно попросить продолжить чтение.</small>}
          {run.result?.url && run.method === 'FETCH' && <p><a href={run.result.url} target="_blank" rel="noopener noreferrer">Открыть источник ↗</a></p>}
          {run.result?.results && <ol className="chat-search-results">{run.result.results.map((source, i) => <li key={`${source.url}:${i}`}><a href={source.href || source.url} target="_blank" rel="noopener noreferrer">{source.title}</a><small>{source.href || source.url}</small><p>{source.snippet}</p></li>)}</ol>}
          {run.result?.notice && <small>{run.result.notice}</small>}
          {run.result?.partial && <p>Часть поисковых движков недоступна. Выдача может быть неполной.</p>}
          {run.result?.binary && <small>Бинарное содержимое не отображается.</small>}
          {run.result?.truncated && <small>Ответ сокращён по лимиту размера.</small>}
          {run.result?.status_code >= 300 && run.result.status_code < 400 && <small>Перенаправление не выполнялось.</small>}
        </details>)}
        {message.role === 'assistant' && statuses[boState(message)] && <small className="chat-reply-status" role="status">{message.error || statuses[boState(message)]}</small>}
        {message.usage?.finish_reason === 'length' && <small>Достигнут лимит ответа. Можно попросить продолжить.</small>}
      </article>)}<div ref={end}/>
    </div>
    <footer className="chat-composer-area">
      {streamError && active && <small role="status">Восстанавливаю соединение. Ответ сохраняется на сервере. {streamError}</small>}
      {active ? <button className="chat-stop" disabled={stop.isPending} onClick={() => stop.mutate()}><IconPlayerStop size={16}/> Остановить ответ</button>
        : ['failed', 'cancelled'].includes(last?.status) && !topic.is_archived && last.id >= topic.context_start_id && <button disabled={retry.isPending} onClick={() => retry.mutate()}>Повторить ответ</button>}
      <ChatComposer key={topicId} onSend={send} disabled={!!active || topic.is_archived || !options.configured} storageKey={draftKey(scope, topicId)}/>
    </footer>
  </>;
}
function ChatComposer({ onSend, disabled, placeholder = 'Напишите сообщение…', storageKey }) {
  const [text, setText] = useState(() => sessionStorage.getItem(storageKey) || '');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const submit = async (event) => {
    event?.preventDefault();
    if (!text.trim() || disabled || pending) return;
    setPending(true); setError('');
    try { await onSend(text.trim()); setText(''); sessionStorage.removeItem(storageKey); }
    catch (e) { setError(e.message); }
    finally { setPending(false); }
  };
  const input = useRef(null);
  const updateDraft = (value) => {
    setText(value);
    sessionStorage.setItem(storageKey, value);
  };
  const insertLine = () => {
    const field = input.current;
    field.focus({ preventScroll: true });
    if (field.value.length >= field.maxLength && field.selectionStart === field.selectionEnd) return;
    field.setRangeText('\n', field.selectionStart, field.selectionEnd, 'end');
    updateDraft(field.value);
    if (field.selectionEnd === field.value.length) field.scrollTop = field.scrollHeight;
  };
  return <form className="chat-composer" onSubmit={submit}>
    <textarea ref={input} aria-label="Сообщение" maxLength={4000} rows={2} value={text} placeholder={placeholder}
      disabled={pending} onChange={(e) => updateDraft(e.target.value)}
      onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void submit(); } }}/>
    <div>
      <small>{text.length} / 4000<span> · Enter — отправить · Shift+Enter — перенос</span></small>
      <button className="chat-newline" type="button" title="Перенос строки" aria-label="Перенос строки"
        disabled={pending} onMouseDown={(event) => event.preventDefault()} onClick={insertLine}><IconCornerDownLeft size={17}/></button>
      <button title="Отправить" aria-label="Отправить" type="submit" disabled={disabled || pending || !text.trim()}><IconSend size={17}/><span>{pending ? 'Отправляю…' : 'Отправить'}</span></button>
    </div>
    {error && <p role="alert">{error}</p>}
  </form>;
}




