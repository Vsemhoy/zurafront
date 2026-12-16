import { Children, memo, useMemo, useState } from 'react';
import { Modal } from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import { IconCalendar, IconCheck, IconChevronUp, IconEdit, IconFolder, IconLink, IconLock } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { eventApi } from '../entities/event/api';
import { eventPreview } from '../entities/event/preview';
import MarkdownRenderer from '../shared/ui/MarkdownRenderer';
import { ImagePreview } from '../shared/ui/ImagePreview';
import { FileImage } from '../shared/ui/PhotoPanel';
import './EventReader.css';

function EventCode({ children, compact = false }) {
  const code = Children.toArray(children)[0];
  if (!code?.props?.className?.split(' ').includes('language-mermaid')) return <pre>{children}</pre>;
  const source = String(code.props.children).trimEnd();
  return <ImagePreview key={source} source={source} kind="mermaid" compact={compact}/>;
}

function PreviewCode(props) {
  return <EventCode {...props} compact/>;
}

function EventContent({ text, format, preview = false }) {
  if (format === 'code') return <pre><code>{text}</code></pre>;
  if (format === 'text') return <p className="event-plain-text">{text}</p>;
  return <MarkdownRenderer codeBlock={preview ? PreviewCode : EventCode}>{text}</MarkdownRenderer>;
}

const PreviewBody = memo(EventContent);

export function EventPreview({ event, onOpen }) {
  const { content, format } = event;
  const { text, truncated } = useMemo(() => eventPreview(content, format), [content, format]);
  return content && <div className="event-day-body">
    {text && <PreviewBody text={text} format={format} preview/>}
    {truncated && <button className="event-preview-more" onClick={() => onOpen(event)}>Читать полностью</button>}
  </div>;
}

export function EventEditButton({ event, onOpen, compact = false }) {
  const label = event.recurrence_frequency ? 'Редактировать серию' : 'Редактировать';
  return <button className="event-edit-action" title={label} aria-label={label}
    onClick={() => onOpen(event, 'edit')}><IconEdit size={14}/>{!compact && label}</button>;
}

export function EventReader({ scopeId, eventId, occurrence, catalog, onClose, onOpen }) {
  const mobile = useMediaQuery('(max-width: 768px)');
  const [copyStatus, setCopyStatus] = useState('');
  const { data: event, error, isPending } = useQuery({
    queryKey: ['event', scopeId, eventId],
    queryFn: () => eventApi.get(scopeId, eventId),
    retry: false,
  });
  const section = catalog.sections?.find((row) => row.id === event?.section_id);
  const category = catalog.categories?.find((row) => row.id === event?.category_id);
  const date = occurrence?.occurrence_start || event?.starts_at || event?.occurred_at || event?.created_at;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopyStatus('Ссылка скопирована');
    } catch { setCopyStatus('Не удалось скопировать ссылку'); }
  };
  return <Modal opened onClose={onClose} size="xl" fullScreen={mobile} padding={0} radius={mobile ? 0 : 'md'}
    zIndex={1100} closeButtonProps={{ 'aria-label': 'Закрыть просмотр' }}
    classNames={{ content: 'event-reader', header: 'event-reader-head', title: 'event-reader-title', body: 'event-reader-body' }}
    title={<span style={{ borderColor: event?.type?.color || '#3975c6' }}>{isPending ? 'Загружаю…' : event?.title || 'Событие'}</span>}>
    {error ? <p className="eventor-error" role="alert">{error.message}</p> : event && <>
      <div className="event-reader-meta">
        {date && <span><IconCalendar size={14}/>{new Date(date).toLocaleString('ru-RU', {
          day: 'numeric', month: 'long', year: 'numeric', ...(!event.is_all_day && { hour: '2-digit', minute: '2-digit' }),
        })}</span>}
        {section && <span><IconFolder size={14}/>{section.name}</span>}
        {event.type && <span className="event-reader-type"><i style={{ background: event.type.color || '#3975c6' }}/>{event.type.name}</span>}
        {event.project && <span className="event-reader-project">{event.project.title || event.project.key}</span>}
        {category && <span>{category.name}</span>}
        {event.is_locked && <IconLock size={14} aria-label="Заблокировано"/>}
        <div className="event-reader-actions">
          {event.parent_id && <button title="Родительское событие" aria-label="Родительское событие" onClick={() => onOpen({ id: event.parent_id })}><IconChevronUp size={16}/></button>}
          {copyStatus && <small role="status">{copyStatus}</small>}
          <button title="Скопировать ссылку" aria-label="Скопировать ссылку" onClick={copy}>{copyStatus === 'Ссылка скопирована' ? <IconCheck size={15}/> : <IconLink size={15}/>}</button>
          <EventEditButton event={event} onOpen={onOpen} compact/>
        </div>
      </div>
      <div className="event-reader-text" tabIndex={0}>
        {event.location && <p>{event.location}</p>}
        {event.meta?.cover_file_id && <FileImage scopeId={scopeId} fileId={event.meta.cover_file_id} alt={event.title} className="event-photo-cover"/>}
        {event.content ? <EventContent text={event.content} format={event.format}/> : <p className="eventor-state">Нет описания</p>}
      </div>
    </>}
  </Modal>;
}
