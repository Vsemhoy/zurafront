import { useEffect, useRef, useState } from 'react';
import { ledgerApi } from '../entities/ledger/api';
import { formatMoney, minorToDecimal, moneyToMinor } from '../entities/ledger/model';

export function PayrollSummary({ value }) {
  if (!value) return null;
  return <div className="ledger-payroll-summary"><strong>{value.profile_title} · версия {value.version.number}</strong><div>{[['На руки','net_minor'],['Начислено','gross_minor'],['Удержания','deductions_minor'],['Взносы сверху','employer_minor'],['Бюджет работодателя','budget_minor']].map(([label,key]) => <span key={key}>{label}: <b>{formatMoney(value[key], value.currency)}</b></span>)}</div><details><summary>Состав расчёта</summary>{value.lines.map((r,i) => <p key={i}>{r.label} · {minorToDecimal(r.rate_bps)}%: {formatMoney(r.amount_minor, value.currency)}</p>)}</details>{value.unallocated_minor !== '0' && <small>Не распределено из бюджета из-за округления: {formatMoney(value.unallocated_minor, value.currency)}</small>}<small>Расчётная оценка. Не подтверждает уплату налогов работодателем. В остаток счёта попадает только сумма на руки.</small></div>;
}

export default function LedgerPayrollFields({ scopeId, options, draft, account, change, active }) {
  const [input, setInput] = useState({ profile_id: draft.payroll_snapshot?.profile_id || '', mode: draft.payroll_snapshot?.mode || 'net', amount: draft.payroll_snapshot?.input_amount || draft.amount || '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const latest = useRef(null);
  useEffect(() => { latest.current = { input: JSON.stringify(input), account: draft.account_id, date: draft.occurred_on }; }, [input, draft.account_id, draft.occurred_on]);
  const eligible = (rows, current) => (rows || []).filter((r) => r.project_id === account?.project_id && (!r.is_archived || r.id === current));
  const calculate = async () => {
    setError(''); setBusy(true);
    const context = JSON.stringify(latest.current);
    try {
      const payload = { ...input, amount: minorToDecimal(moneyToMinor(input.amount)), account_id: draft.account_id, occurred_on: draft.occurred_on };
      const snapshot = await ledgerApi.payrollPreview(scopeId, payload);
      if (JSON.stringify(latest.current) !== context) throw new Error('Поля изменились во время расчёта. Рассчитайте ещё раз.');
      change((old) => ({ ...old, payroll: { profile_id: input.profile_id, mode: input.mode, amount: payload.amount, version_number: snapshot.version.number }, payroll_snapshot: snapshot, amount: minorToDecimal(snapshot.net_minor) }));
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  if (!['income','expense'].includes(draft.kind)) return null;
  return <div className="ledger-payroll-fields">
    {!draft.has_exploitation && <label>Экономический смысл<select value={draft.transit_group_id ? 'transit' : draft.transit_mode ? 'transit' : 'own'} onChange={(e) => change((old) => ({ ...old, transit_mode: e.target.value === 'transit', transit_group_id: '', ...(e.target.value === 'transit' ? { income_type_id: '', payroll: null, payroll_snapshot: null } : {}) }))}><option value="own">Собственные деньги</option><option value="transit">Транзит · оплата за другого</option></select></label>}
    {(draft.transit_group_id || draft.transit_mode) ? <><label>Группа транзита<select required value={draft.transit_group_id || ''} onChange={(e) => change((old) => ({ ...old, transit_group_id: e.target.value }))}><option value="">Выберите группу</option>{eligible(options.transit_groups, draft.transit_group_id).filter((g) => g.currency === account?.currency).map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}</select></label><small>Создать группу можно в разделе Ledger → Доходы и транзит. Эта операция меняет остаток, но не личные доходы или расходы.</small></> : draft.kind === 'income' && <>
      <label>Тип дохода<select value={draft.income_type_id || ''} onChange={(e) => change((old) => ({ ...old, income_type_id: e.target.value }))}><option value="">Без типа дохода</option>{eligible(options.income_types, draft.income_type_id).map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</select></label>
      {active && <details><summary>Рассчитать удержания и бюджет</summary><div className="ledger-form-row"><label>Профиль<select value={input.profile_id} onChange={(e) => setInput({ ...input, profile_id: e.target.value })}><option value="">Без профиля</option>{eligible(options.payroll_profiles, draft.payroll_snapshot?.profile_id).map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</select></label><label>Известна сумма<select value={input.mode} onChange={(e) => setInput({ ...input, mode: e.target.value })}><option value="net">На руки</option><option value="gross">Начислено до удержаний</option><option value="budget">Полный бюджет работодателя</option></select></label></div><label>Исходная сумма<input inputMode="decimal" value={input.amount} onChange={(e) => setInput({ ...input, amount: e.target.value })}/></label><button type="button" disabled={busy || !input.profile_id || !account} onClick={calculate}>{busy ? 'Считаю…' : 'Рассчитать и подставить сумму на руки'}</button><small>Профили создаются в разделе «Доходы и транзит». Если выплата ещё не получена, выберите статус «Запланировано».</small></details>}
      {error && <p role="alert" className="ledger-error">{error}</p>}
      <PayrollSummary value={draft.payroll_snapshot}/>
      {draft.payroll_snapshot && active && <button type="button" onClick={() => change((old) => ({ ...old, payroll: null, payroll_snapshot: null }))}>Отсоединить расчёт</button>}
    </>}
  </div>;
}

