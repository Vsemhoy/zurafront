import { useQuery } from '@tanstack/react-query';
import { ledgerApi } from '../entities/ledger/api';
import { ledgerPeriodFilters } from '../entities/ledger/flow';
import { formatMoney } from '../entities/ledger/model';

export default function LedgerIncomeReport({ scopeId, params, change, projects }) {
  const filters = { ...ledgerPeriodFilters(params, true), group_by: 'income', ...(params.get('allocation_project_id') ? { allocation_project_id: params.get('allocation_project_id') } : {}) };
  const query = useQuery({ queryKey: ['ledger-report', scopeId, filters], queryFn: ({ signal }) => ledgerApi.report(scopeId, filters, signal) });
  return <section><div className="ledger-filters"><select aria-label="Проект доходов" value={params.get('allocation_project_id') || ''} onChange={(e) => change('allocation_project_id', e.target.value)}><option value="">Все проекты операций</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</select></div>
    <p>Собственные доходы без транзита. Продажи — выручка, а не прибыль. Начисления и удержания показаны только для операций с сохранённым расчётом; валюты не смешиваются.</p>
    {query.isPending ? <p>Считаю…</p> : query.error ? <p role="alert">{query.error.message}</p> : <><small>{query.data.forecast ? 'Прогноз с запланированными операциями' : 'Проведённые операции'} по {query.data.as_of}</small><div className="ledger-table-scroll"><table className="ledger-table"><thead><tr><th>Месяц</th><th>Тип дохода</th><th>Валюта</th><th>Получено / ожидается</th><th>Из них с расчётом</th><th>Начислено*</th><th>Удержания*</th><th>Работодатель сверху*</th><th>Полный бюджет*</th></tr></thead><tbody>{[...query.data.items].sort((a,b) => a.month.localeCompare(b.month) || a.title.localeCompare(b.title)).map((r) => <tr key={r.month + r.currency + r.income_type_id}><td>{r.month}</td><td>{r.title}</td><td>{r.currency}</td>{['net_minor','calculated_net_minor','gross_minor','deductions_minor','employer_minor','budget_minor'].map((k) => <td key={k}>{formatMoney(r[k])}</td>)}</tr>)}</tbody></table></div>{!query.data.items.length && <p>Доходов за период нет.</p>}<small>* Оценка по сохранённым профилям, без подтверждения налоговых платежей.</small></>}
  </section>;
}

