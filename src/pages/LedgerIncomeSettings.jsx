import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ledgerApi } from '../entities/ledger/api';
import { formatMoney, rateToBasisPoints, minorToDecimal, newTransaction } from '../entities/ledger/model';
import './LedgerIncome.css';

const sections = { type: ['Типы доходов', 'income_types', 'income-types'], transit: ['Транзит', 'transit_groups', 'transit-groups'], profile: ['Профили удержаний', 'payroll_profiles', 'payroll-profiles'] };
const blankRule = () => ({ label: '', side: 'deduction', rate: '' });

export default function LedgerIncomeSettings({ scopeId, options, projectId, onSaved }) {
  const [kind, setKind] = useState('type');
  const [edit, setEdit] = useState(null);
  const [error, setError] = useState('');
  const projects = options.projects.filter((p) => kind === 'transit' ? p.can_write : p.can_manage);
  const rows = (options[sections[kind][1]] || []).filter((r) => !projectId || r.project_id === projectId);
  const begin = (row) => {
    setError('');
    setEdit(row ? { ...row, addVersion: false, effective_from: newTransaction().occurred_on, rules: (row.versions?.at(-1)?.rules || []).map((r) => ({ ...r, rate: minorToDecimal(r.rate_bps) })) } : {
      title: '', project_id: projects.find((p) => p.id === projectId)?.id || projects[0]?.id || '', currency: 'RUB', counterparty: '', is_archived: false,
      addVersion: kind === 'profile', effective_from: newTransaction().occurred_on, rules: [blankRule()],
    });
  };
  const save = useMutation({
    mutationFn: async () => {
      const payload = { title: edit.title.trim(), is_archived: edit.is_archived, ...(edit.id ? { revision: edit.revision } : { project_id: edit.project_id }) };
      if (kind === 'transit') { payload.counterparty = edit.counterparty || null; if (!edit.id) payload.currency = edit.currency; }
      if (kind === 'profile' && edit.addVersion) payload.version = { effective_from: edit.effective_from, rules: edit.rules.map((r) => ({ label: r.label.trim(), side: r.side, rate_bps: rateToBasisPoints(r.rate) })) };
      return ledgerApi.saveIncomeSetting(scopeId, sections[kind][2], edit.id, payload);
    },
    onSuccess: () => { setEdit(null); setError(''); onSaved(); },
    onError: (e) => setError(e.message),
  });
  const field = (key, value) => setEdit((old) => ({ ...old, [key]: value }));
  return <section className="ledger-income-settings">
    <div className="ledger-tabs">{Object.entries(sections).map(([id, [title]]) => <button key={id} disabled={save.isPending} aria-pressed={kind === id} onClick={() => { setKind(id); setEdit(null); setError(''); }}>{title}</button>)}</div>
    <p>{kind === 'type' ? 'Зарплата, продажи, услуги — создайте свои типы. Категория описывает назначение, тип дохода — источник денег.' : kind === 'transit' ? 'Чужие деньги на оплату: плюс — осталось вернуть или потратить; минус — вам должны возместить. Остаток включает все счета проекта, в том числе архивные.' : 'Процентные правила от начисленной суммы. Удержания вычитаются из неё, взносы работодателя начисляются сверху. Это оценка, без автоматической прогрессивной шкалы и вычетов.'}</p>
    {!edit && projects.length > 0 && <button className="ledger-primary" onClick={() => begin(null)}>Добавить</button>}
    {error && <p role="alert" className="ledger-error">{error}</p>}
    {edit && <form className="ledger-income-form" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <fieldset disabled={save.isPending}><legend>{edit.id ? 'Редактирование' : 'Новая запись'}</legend>
        <div className="ledger-form-row"><label>Название<input required maxLength={160} value={edit.title} onChange={(e) => field('title', e.target.value)}/></label><label>Проект<select required disabled={!!edit.id} value={edit.project_id} onChange={(e) => field('project_id', e.target.value)}><option value="">Выберите проект</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</select></label></div>
        {kind === 'transit' && <div className="ledger-form-row"><label>Контрагент<input maxLength={255} value={edit.counterparty || ''} onChange={(e) => field('counterparty', e.target.value)}/></label><label>Валюта<select disabled={!!edit.id} value={edit.currency} onChange={(e) => field('currency', e.target.value)}>{options.currencies.map((c) => <option key={c}>{c}</option>)}</select></label></div>}
        {kind === 'profile' && <>{edit.id && <label className="ledger-check"><input type="checkbox" checked={edit.addVersion} onChange={(e) => field('addVersion', e.target.checked)}/>Добавить новую версию ставок</label>}
          {edit.addVersion && <><label>Действует с<input type="date" required value={edit.effective_from} onChange={(e) => field('effective_from', e.target.value)}/></label>
            {edit.rules.map((r, i) => <div className="ledger-rule-row" key={i}>
              <input aria-label="Название правила" required placeholder="Например, НДФЛ" maxLength={120} value={r.label} onChange={(e) => field('rules', edit.rules.map((v, j) => j === i ? { ...v, label: e.target.value } : v))}/>
              <select aria-label="Сторона начисления" value={r.side} onChange={(e) => field('rules', edit.rules.map((v, j) => j === i ? { ...v, side: e.target.value } : v))}><option value="deduction">Из начисленной суммы</option><option value="employer">Сверху за счёт работодателя</option></select>
              <input aria-label="Ставка, %" required placeholder="%" inputMode="decimal" pattern="[0-9]{1,4}([.,][0-9]{1,2})?" value={r.rate} onChange={(e) => field('rules', edit.rules.map((v, j) => j === i ? { ...v, rate: e.target.value } : v))}/>
              <button type="button" aria-label="Удалить правило" disabled={edit.rules.length === 1} onClick={() => field('rules', edit.rules.filter((_, j) => j !== i))}>×</button>
            </div>)}<button type="button" disabled={edit.rules.length >= 20} onClick={() => field('rules', [...edit.rules, blankRule()])}>Добавить правило</button><small>Ставки вводятся вручную. Округление до копеек; новая версия не меняет сохранённые расчёты.</small></>}
        </>}
        <label className="ledger-check"><input type="checkbox" checked={edit.is_archived} onChange={(e) => field('is_archived', e.target.checked)}/>Архив</label>
        <div className="ledger-section-actions"><button type="submit">Сохранить</button><button type="button" onClick={() => setEdit(null)}>Отменить</button></div>
      </fieldset>
    </form>}
    <div className="ledger-income-grid">{rows.map((row) => <article key={row.id}><header><strong>{row.title}{row.is_archived ? ' · Архив' : ''}</strong>{projects.some((p) => p.id === row.project_id) && <button onClick={() => begin(row)} disabled={save.isPending}>Изменить</button>}</header><small>{options.projects.find((p) => p.id === row.project_id)?.title}</small>
      {kind === 'transit' && <><p>{row.counterparty}</p><p>На сегодня: <b>{formatMoney(row.balance_today_minor, row.currency)}</b></p><p>С учётом будущих: <b>{formatMoney(row.forecast_minor, row.currency)}</b></p><Link to={`/ledger?transit_group_id=${row.id}`}>Операции группы</Link></>}
      {kind === 'profile' && <details><summary>История ставок · {row.versions.length}</summary>{row.versions.map((v) => <div key={v.number}><b>Версия {v.number} · с {v.effective_from}</b><ul>{v.rules.map((r, i) => <li key={i}>{r.label}: {minorToDecimal(r.rate_bps)}% · {r.side === 'deduction' ? 'удержание' : 'сверху'}</li>)}</ul></div>)}</details>}
      {kind === 'type' && <Link to={`/ledger?income_type_id=${row.id}`}>Операции типа</Link>}
    </article>)}</div>
    {!rows.length && <p>Записей пока нет.</p>}
  </section>;
}

