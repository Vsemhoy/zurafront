import { useState } from 'react';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { IconDownload, IconRefresh, IconFolderSearch } from '@tabler/icons-react';
import { apiRequest } from '../api';
import './SExplorerPage.css';

const labels = { ready: 'Готово', pending: 'В очереди', retry: 'Повтор обработки', auth_required: 'Нужен вход', needs_review: 'Нужна проверка', expired: 'Файл удалён', outside_window: 'Вне периода', partial: 'Частично', complete: 'Завершено', completed: 'Завершено', running: 'Сканирование', ok: 'Готово' };
const categories = { movies: 'Фильмы', series: 'Сериалы', animation: 'Мультфильмы' };
const date = (value) => value ? new Date(value * 1000).toLocaleString('ru-RU') : '—';
const safeUrl = (value) => { try { const url = new URL(value); return ['https:', 'http:'].includes(url.protocol) ? url.href : undefined; } catch { return undefined; } };

export function SExplorerPage() {
  const [params, setParams] = useSearchParams();
  const cache = useQueryClient();
  const category = params.get('category') || '';
  const source = params.get('source') || '';
  const status = params.get('status') || 'ready';
  const [query, setQuery] = useState('');
  const info = useQuery({ queryKey: ['sexplorer-status'], queryFn: () => apiRequest('/sexplorer/status'), staleTime: 30000, retry: false });
  const topics = useInfiniteQuery({ queryKey: ['sexplorer-topics', category, source, status], initialPageParam: 0,
    queryFn: ({ pageParam }) => apiRequest('/sexplorer/topics?' + new URLSearchParams({ ...(category ? { category } : {}), ...(source ? { source } : {}), ...(status !== 'all' ? { status } : {}), after: pageParam })),
    getNextPageParam: (last) => last.next_cursor ?? undefined, retry: false });
  const change = (key, value) => { const next = new URLSearchParams(params); if (value) next.set(key, value); else next.delete(key); setParams(next); };
  const rows = topics.data?.pages.flatMap((page) => page.items) || [];
  const filtered = rows.filter((row) => row.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  const counts = (info.data?.counts || []).filter((row) => !source || row.source === source).reduce((out, row) => ({ ...out, [row.status]: (out[row.status] || 0) + row.count }), {});
  return <main className="sexplorer-page">
    <header><div><h1><IconFolderSearch size={23}/> SExplorer</h1><p>Каталог раздач · скачивание torrent-файлов</p></div><button disabled={info.isFetching || topics.isFetching} onClick={() => { void cache.invalidateQueries({ queryKey: ['sexplorer-status'] }); void cache.invalidateQueries({ queryKey: ['sexplorer-topics'] }); }}><IconRefresh size={15}/> Обновить</button></header>
    {info.error && <p role="alert">{info.error.message}</p>}
    <div className="sexplorer-stats">{Object.entries(counts).map(([key, count]) => <div key={key}><strong>{count}</strong><span>{labels[key] || key}</span></div>)}</div>
    <details className="sexplorer-scanning"><summary>Сканирование источников <span>Последний запуск: {date(info.data?.latest_scan?.finished_at)} · {labels[info.data?.latest_scan?.status] || info.data?.latest_scan?.status || '—'}</span></summary>
      {info.isPending && <p>Загрузка состояния…</p>}
      {info.data?.sources.map((item) => <section key={item.id}><h2>{item.id} · {item.enabled ? 'Включён' : 'Отключён'}</h2><p>Посещено {item.sections.filter((s) => s.visited).length} из {item.sections.length} разделов; завершено {item.sections.filter((s) => s.last_complete).length}. {item.initial_coverage_complete ? 'Начальный обход завершён.' : 'Начальный обход ещё не завершён.'}</p>{item.has_error && <p role="alert">Последний обход завершился с ошибкой источника.</p>}<div className="sexplorer-sections">{item.sections.map((s) => <div key={s.section}><span>{s.name}</span><small>{s.has_error ? 'Ошибка обработки' : s.last_complete ? 'Обойдён · ' + date(s.last_complete) : s.visited ? 'Частично' : 'Ещё не посещён'}</small></div>)}</div></section>)}
    </details>
    <div className="sexplorer-filters"><select aria-label="Категория" value={category} onChange={(e) => change('category', e.target.value)}><option value="">Все категории</option>{Object.entries(categories).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select><select aria-label="Источник" value={source} onChange={(e) => change('source', e.target.value)}><option value="">Все источники</option>{info.data?.sources.map((item) => <option key={item.id} value={item.id}>{item.id}</option>)}</select><select aria-label="Состояние" value={status} onChange={(e) => change('status', e.target.value)}><option value="all">Все состояния</option>{Object.entries(labels).filter(([key]) => !['partial', 'complete', 'completed', 'running', 'ok', 'outside_window'].includes(key)).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select><input aria-label="Поиск по загруженным названиям" placeholder="Поиск среди загруженных…" value={query} onChange={(e) => setQuery(e.target.value)}/></div>
    <p className="sexplorer-note">Загружено: {rows.length}{query && ` · найдено: ${filtered.length}`}. Поиск по названию работает только среди загруженных записей. Темы вне периода доступны только в счётчиках. Обновление страницы не запускает сканирование.</p>
    {topics.isPending && <p role="status">Загрузка каталога…</p>}{topics.error && <p role="alert">{topics.error.message} <button onClick={() => topics.refetch()}>Повторить</button></p>}
    {!topics.isPending && !topics.error && !filtered.length && <p>Подходящих записей нет{topics.hasNextPage ? ' среди загруженных. Попробуйте загрузить ещё.' : '.'}</p>}
    <div className="sexplorer-catalog">{filtered.map((row) => <Topic key={row.id} row={row}/>)}</div>
    {topics.hasNextPage && <button className="sexplorer-more" disabled={topics.isFetchingNextPage} onClick={() => topics.fetchNextPage()}>{topics.isFetchingNextPage ? 'Загрузка…' : 'Загрузить ещё'}</button>}
  </main>;
}
function googleMovieQuery(title) {
  const year = title.match(/\[\s*((?:18|19|20)\d{2})\b/)?.[1]
    || title.match(/\b((?:18|19|20)\d{2})\b/)?.[1];
  const name = title.split('/')[0].split('[')[0].replace(/\s+\([^)]*\)\s*$/, '').trim();
  return [name, year && !name.includes(year) ? year : ''].filter(Boolean).join(' ');
}
function Topic({ row }) {
  const googleQuery = googleMovieQuery(row.title);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [link, setLink] = useState(null);
  const createLink = async () => { setBusy(true); setError(''); setLink(null); try { setLink(await apiRequest(`/sexplorer/topics/${row.id}/download-link`, { method: 'POST', body: '{}' })); } catch (e) { setError(e.message); } finally { setBusy(false); } };
  const available = row.status === 'ready' && row.torrent_available;
  return <article><div><h2>{safeUrl(row.url) ? <a href={safeUrl(row.url)} target="_blank" rel="noopener noreferrer">{row.title}</a> : row.title}</h2><p>{categories[row.category] || row.category} · {row.source} · {date(row.published_at)} · {labels[row.status] || row.status} · <a href={`https://www.google.com/search?q=${encodeURIComponent(googleQuery)}`} target="_blank" rel="noopener noreferrer" title={`Поиск: ${googleQuery}`}>В Google ↗</a></p>{error && <p role="alert">{error}</p>}{link && <p><a href={link.url} referrerPolicy="no-referrer">Скачать .torrent</a> <span>· ссылка до {date(link.expires_at)}</span></p>}</div><button disabled={!available || busy} onClick={createLink} title={available ? 'Получить временную ссылку на torrent-файл' : 'Файл пока недоступен'}><IconDownload size={15}/>{busy ? 'Готовлю…' : link ? 'Обновить ссылку' : '.torrent'}</button></article>;
}
