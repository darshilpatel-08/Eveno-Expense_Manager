import React, { useMemo } from 'react';
import { ArrowUpRight, ReceiptText, Repeat } from 'lucide-react';
import {
  formatMinorMoney,
  formatMoney,
  formatShortDate,
} from '../store/constants.js';

const CIRCUMFERENCE = 2 * Math.PI * 38;

export default function Overview({
  expenses,
  rooms,
  computed,
  currency,
  searchQuery,
  onNavigate,
  onOpenRoom,
  onEditExpense,
  onOpenSettle,
}) {
  const q = searchQuery.trim().toLowerCase();

  const recentExpenses = useMemo(() => {
    const filtered = !q
      ? expenses
      : expenses.filter(
          (exp) =>
            exp.title.toLowerCase().includes(q) ||
            exp.roomName.toLowerCase().includes(q) ||
            exp.paidByName.toLowerCase().includes(q),
        );
    return filtered.slice(0, 5);
  }, [expenses, q]);

  let offset = 0;
  const donutSegments = computed.spendingSlices.map((slice) => {
    const length = (slice.percent / 100) * CIRCUMFERENCE;
    const seg = { ...slice, length, offset };
    offset += length;
    return seg;
  });

  return (
    <>
      <section className="summary-grid four-col" aria-label="Financial summary">
        <article className="summary-card">
          <div className="card-label">
            <span>You are owed</span>
            <span className="metric-badge positive">Gets back</span>
          </div>
          <div>
            <strong className={computed.userOwedTotal > 0 ? 'positive' : ''}>
              {formatMoney(computed.userOwedTotal, currency)}
            </strong>
            <p>Across {rooms.length} room{rooms.length === 1 ? '' : 's'}</p>
          </div>
        </article>

        <article className="summary-card">
          <div className="card-label">
            <span>You have to pay</span>
            <span className={`metric-badge ${computed.userToPayTotal > 0 ? 'negative-badge' : 'positive'}`}>
              {computed.userToPayTotal > 0 ? 'Due' : 'Clear'}
            </span>
          </div>
          <div>
            <strong className={computed.userToPayTotal > 0 ? 'negative' : ''}>
              {formatMoney(computed.userToPayTotal, currency)}
            </strong>
            <p>
              Net: {computed.userNetBalance >= 0 ? '+' : ''}
              {formatMoney(computed.userNetBalance, currency)}
            </p>
          </div>
        </article>

        <article className="summary-card">
          <div className="card-label">
            <span>Transactions needed</span>
            <span className="metric-badge">
              {computed.userTransactionsNeeded} yours
            </span>
          </div>
          <div>
            <strong>{computed.openTransferCount}</strong>
            <p>Minimal transfers to settle all rooms</p>
          </div>
        </article>

        <article
          className="summary-card clickable-card"
          onClick={() => onNavigate('personal')}
          title="Open Personal Expenses"
        >
          <div className="card-label">
            <span>Personal expenses</span>
            <span className="metric-badge">Private</span>
          </div>
          <div>
            <strong>{formatMoney(computed.personalTotal, currency)}</strong>
            <p>Not linked to any room</p>
          </div>
        </article>
      </section>

      <section className="dashboard-grid">
        <article className="panel activity-panel">
          <div className="panel-header">
            <div>
              <h2>Recent expenses</h2>
              <p>
                {q
                  ? `Showing matches for "${searchQuery}"`
                  : 'Latest shared expenses saved in MongoDB'}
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
                    ? 'No expenses yet. Create a room and add your first expense.'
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
                    <th className="align-right">Split</th>
                  </tr>
                </thead>
                <tbody>
                  {recentExpenses.map((exp) => (
                    <tr
                      key={exp._id}
                      className="clickable-row"
                      onClick={() => onEditExpense(exp)}
                      title="Click to edit expense"
                    >
                      <td>
                        <div className="expense-name">
                          <span className="expense-icon">
                            <ReceiptText size={18} />
                          </span>
                          <div>
                            <strong>
                              {exp.title}
                              {exp.recurringBillId && (
                                <span className="recurring-badge">
                                  <Repeat size={10} /> Recurring
                                </span>
                              )}
                            </strong>
                            <span>{exp.roomName}</span>
                          </div>
                        </div>
                      </td>
                      <td>{formatShortDate(exp.date || exp.createdAt)}</td>
                      <td>{exp.paidByName}</td>
                      <td className="align-right amount">
                        {formatMinorMoney(exp.totalBaseAmount, exp.currency)}
                      </td>
                      <td className="align-right">
                        <span className="status pending">
                          {exp.splitType} ({exp.splits?.length || 0})
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </article>

        <div className="right-column">
          <article className="panel spending-panel">
            <div className="panel-header compact">
              <h2>Spending by room</h2>
              <span>{rooms.length} room{rooms.length === 1 ? '' : 's'}</span>
            </div>
            <div className="donut">
              <svg viewBox="0 0 100 100" aria-label="Spending by room chart">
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
                    <strong>{formatMoney(slice.amount, slice.currency, { decimals: 0 })}</strong>
                  </div>
                ))
              )}
            </div>
          </article>

          <article className="panel balance-panel">
            <div className="panel-header compact">
              <h2>Room overview</h2>
              <button
                className="text-button"
                type="button"
                onClick={() => onOpenSettle(null, null)}
              >
                Settle up
              </button>
            </div>
            <div className="balance-list">
              {rooms.length === 0 ? (
                <p className="muted-note" style={{ padding: '20px 0' }}>
                  No rooms yet. Create a room to track balances.
                </p>
              ) : (
                rooms.map((room) => {
                  const gs = computed.groupStats[room._id] || {
                    totalSpent: 0,
                    suggestedCount: 0,
                  };
                  return (
                    <button
                      key={room._id}
                      type="button"
                      className="balance-row-btn"
                      onClick={() => onOpenRoom(room._id)}
                    >
                      <span>
                        <strong>{room.name}</strong>
                        <small>
                          {gs.suggestedCount === 0
                            ? 'All settled up'
                            : `${gs.suggestedCount} transfer${gs.suggestedCount === 1 ? '' : 's'} due`}
                        </small>
                      </span>
                      <b>{formatMoney(gs.totalSpent, room.currency, { decimals: 0 })}</b>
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
