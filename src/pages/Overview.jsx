import React, { useMemo } from 'react';
import { ArrowUpRight } from 'lucide-react';
import {
  CATEGORY_MAP,
  formatMoney,
  formatShortDate,
  getExpenseDisplayStatus,
} from '../store/constants.js';

const CIRCUMFERENCE = 2 * Math.PI * 38;

export default function Overview({
  expenses,
  groups,
  groupMap,
  computed,
  currency,
  searchQuery,
  onNavigate,
  onOpenGroup,
  onEditExpense,
  onOpenSettle,
}) {
  const q = searchQuery.trim().toLowerCase();

  const recentExpenses = useMemo(() => {
    const sorted = [...expenses].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const filtered = !q
      ? sorted
      : sorted.filter((exp) => {
          const groupName = groupMap[exp.groupId]?.name || '';
          const catLabel = CATEGORY_MAP[exp.category]?.label || '';
          return (
            exp.name.toLowerCase().includes(q) ||
            groupName.toLowerCase().includes(q) ||
            exp.paidBy.toLowerCase().includes(q) ||
            catLabel.toLowerCase().includes(q)
          );
        });
    return filtered.slice(0, 5);
  }, [expenses, groupMap, q]);

  const activeGroupCount = groups.length;
  const openCount = expenses.filter((e) => e.status !== 'settled').length;
  const sharePct =
    computed.totalVolume > 0
      ? Math.round((computed.userShareTotal / computed.totalVolume) * 100)
      : 0;

  let offset = 0;
  const donutSegments = computed.spendingSlices.map((slice) => {
    const length = (slice.percent / 100) * CIRCUMFERENCE;
    const seg = { ...slice, length, offset };
    offset += length;
    return seg;
  });

  const balanceLabel = computed.netBalance >= 0 ? 'Net owed to you' : 'Net you owe';
  const monthLabel = new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' });

  return (
    <>
      <section className="summary-grid" aria-label="Financial summary">
        <article className="summary-card">
          <div className="card-label">
            <span>{balanceLabel}</span>
            <span className={`metric-badge ${computed.netBalance >= 0 ? 'positive' : 'negative-badge'}`}>
              {openCount} open
            </span>
          </div>
          <div>
            <strong className={computed.netBalance < 0 ? 'negative' : ''}>
              {formatMoney(Math.abs(computed.netBalance), currency)}
            </strong>
            <p>
              {formatMoney(computed.owedToYou, currency)} in · {formatMoney(computed.youOwe, currency)} out
            </p>
          </div>
        </article>

        <article className="summary-card">
          <div className="card-label">
            <span>Your share</span>
            <span className="metric-badge">{sharePct}% share</span>
          </div>
          <div>
            <strong>{formatMoney(computed.userShareTotal, currency)}</strong>
            <p>Across {activeGroupCount} active group{activeGroupCount === 1 ? '' : 's'}</p>
          </div>
        </article>

        <article className="summary-card">
          <div className="card-label">
            <span>Total tracked</span>
            <span className="metric-badge">
              {expenses.length} expense{expenses.length === 1 ? '' : 's'}
            </span>
          </div>
          <div>
            <strong>{formatMoney(computed.totalVolume, currency)}</strong>
            <p>
              {computed.pendingAmount > 0
                ? `${formatMoney(computed.pendingAmount, currency)} pending split`
                : 'All splits up to date'}
            </p>
          </div>
        </article>
      </section>

      <section className="dashboard-grid">
        <article className="panel activity-panel">
          <div className="panel-header">
            <div>
              <h2>Recent activity</h2>
              <p>
                {q
                  ? `Showing matches for "${searchQuery}"`
                  : 'Latest shared expenses and settlements'}
              </p>
            </div>
            <button className="text-button" type="button" onClick={() => onNavigate('expenses')}>
              View all <ArrowUpRight size={15} />
            </button>
          </div>
          <div className="table-wrap">
            {recentExpenses.length === 0 ? (
              <div className="empty-state">
                <p>
                  {expenses.length === 0
                    ? 'No expenses yet. Create a group and add your first expense.'
                    : 'No expenses match your search.'}
                </p>
              </div>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Expense</th>
                    <th>Date</th>
                    <th>Paid by</th>
                    <th className="align-right">Amount</th>
                    <th className="align-right">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {recentExpenses.map((exp) => {
                    const cat = CATEGORY_MAP[exp.category] || CATEGORY_MAP.other;
                    const Icon = cat.icon;
                    const groupName = groupMap[exp.groupId]?.name || 'Unassigned';
                    const statusInfo = getExpenseDisplayStatus(exp);
                    return (
                      <tr
                        key={exp.id}
                        className="clickable-row"
                        onClick={() => onEditExpense(exp)}
                        title="Click to edit expense"
                      >
                        <td>
                          <div className="expense-name">
                            <span className="expense-icon">
                              <Icon size={18} />
                            </span>
                            <div>
                              <strong>{exp.name}</strong>
                              <span>{groupName}</span>
                            </div>
                          </div>
                        </td>
                        <td>{formatShortDate(exp.date)}</td>
                        <td>{exp.paidBy}</td>
                        <td className="align-right amount">{formatMoney(exp.amount, currency)}</td>
                        <td className="align-right">
                          <span className={`status ${statusInfo.className}`}>
                            {statusInfo.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </article>

        <div className="right-column">
          <article className="panel spending-panel">
            <div className="panel-header compact">
              <h2>Monthly spending</h2>
              <span>{monthLabel}</span>
            </div>
            <div className="donut">
              <svg viewBox="0 0 100 100" aria-label="Monthly spending chart">
                <circle
                  cx="50"
                  cy="50"
                  r="38"
                  fill="none"
                  stroke="var(--surface-subtle)"
                  strokeWidth="12"
                />
                {donutSegments.map((seg) => (
                  <circle
                    key={seg.key}
                    cx="50"
                    cy="50"
                    r="38"
                    fill="none"
                    stroke={seg.stroke}
                    strokeWidth="12"
                    strokeDasharray={`${seg.length} ${CIRCUMFERENCE}`}
                    strokeDashoffset={-seg.offset}
                  />
                ))}
              </svg>
              <div>
                <span>Total</span>
                <strong>{formatMoney(computed.totalVolume, currency, { decimals: 0 })}</strong>
              </div>
            </div>
            <div className="spending-list">
              {computed.spendingSlices.length === 0 ? (
                <p className="muted-note">No expenses logged yet.</p>
              ) : (
                computed.spendingSlices.map((slice) => (
                  <div key={slice.key}>
                    <span>
                      <i className={slice.colorClass} />
                      {slice.label}
                    </span>
                    <strong>{formatMoney(slice.amount, currency, { decimals: 0 })}</strong>
                  </div>
                ))
              )}
            </div>
          </article>

          <article className="panel balance-panel">
            <div className="panel-header compact">
              <h2>Balance overview</h2>
              <button
                className="text-button"
                type="button"
                onClick={() => onOpenSettle(null)}
              >
                Settle up
              </button>
            </div>
            <div className="balance-list">
              {groups.length === 0 ? (
                <p className="muted-note" style={{ padding: '20px 0' }}>
                  No groups yet. Create a group to track balances.
                </p>
              ) : (
                groups.map((group) => {
                  const gs = computed.groupStats[group.id] || {
                    netBalance: 0,
                    pendingAmount: 0,
                  };
                  let subtitle = 'All settled up';
                  let valueText = formatMoney(0, currency, { decimals: 0 });
                  let valueClass = '';

                  if (gs.netBalance > 0.01) {
                    subtitle = 'Owed to you';
                    valueText = formatMoney(gs.netBalance, currency, { decimals: 0, showPlus: true });
                    valueClass = 'positive';
                  } else if (gs.netBalance < -0.01) {
                    subtitle = 'You owe';
                    valueText = formatMoney(gs.netBalance, currency, { decimals: 0 });
                    valueClass = 'negative';
                  } else if (gs.pendingAmount > 0.01) {
                    subtitle = 'Pending split';
                    valueText = formatMoney(gs.pendingAmount, currency, { decimals: 0 });
                  }

                  return (
                    <button
                      key={group.id}
                      type="button"
                      className="balance-row-btn"
                      onClick={() => onOpenGroup(group.id)}
                    >
                      <span>
                        <strong>{group.name}</strong>
                        <small>{subtitle}</small>
                      </span>
                      <b className={valueClass}>{valueText}</b>
                    </button>
                  );
                })
              )}
            </div>
          </article>
        </div>
      </section>
    </>
  );
}
