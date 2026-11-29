import test from 'node:test';
import assert from 'node:assert/strict';
import { ledgerPayload } from './model.js';
import { ledgerFlowMonthTotals, reportSeries, summarizeLedgerReport } from './flow.js';

test('transit does not inflate income or expense, but stays visible in monthly reconciliation', () => {
  const rows = ledgerFlowMonthTotals('2026-11', [{ id: 'a' }], [
    { account_id: 'a', kind: 'income', amount_minor: '100000', occurred_on: '2026-11-01', status: 'posted', transit_group_id: 'group' },
    { account_id: 'a', kind: 'expense', amount_minor: '60000', occurred_on: '2026-11-02', status: 'posted', transit_group_id: 'group' },
    { account_id: 'a', kind: 'income', amount_minor: '5000', occurred_on: '2026-11-02', status: 'posted' },
  ], { a: [{ date: '2026-11-30', opening_minor: '0', closing_minor: '45000', interest_minor: '0' }] }, '2026-11-30');
  assert.equal(rows.get('a').income, '5000');
  assert.equal(rows.get('a').expense, '0');
  assert.equal(rows.get('a').transit, '40000');
  assert.equal(rows.get('a').closing_minor, '45000');
  const summary = summarizeLedgerReport([{ ...rows.get('a'), account_id: 'a', month: '2026-11', currency: 'RUB' }], [{ id: 'a', currency: 'RUB' }], 'RUB');
  assert.equal(reportSeries(summary)[0].transit, '40000');
});

test('transaction edits preserve snapshots unless calculation is explicitly replaced or detached', () => {
  const original = { id: 'x', revision: 3, kind: 'income', amount: '87000', title: 'Salary', occurred_on: '2026-11-01', status: 'posted', income_type_id: 'salary', transit_group_id: null, payroll_snapshot: { net_minor: '8700000' } };
  assert.deepEqual(ledgerPayload('transaction', { ...original, title: 'Updated' }, original), { title: 'Updated', revision: 3 });
  const changed = ledgerPayload('transaction', { ...original, income_type_id: '', transit_group_id: 'group', payroll: null, payroll_snapshot: null }, original);
  assert.equal(changed.income_type_id, null);
  assert.equal(changed.transit_group_id, 'group');
  assert.equal(changed.payroll, null);
  assert.equal(Object.hasOwn(changed, 'payroll_snapshot'), false);
  const calculated = ledgerPayload('transaction', { ...original, payroll: { profile_id: 'p', mode: 'net', amount: '87000.00' } }, original);
  assert.deepEqual(calculated.payroll, { profile_id: 'p', mode: 'net', amount: '87000.00' });
});
