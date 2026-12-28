import React, { useMemo, useState } from 'react';
import { CheckCircle2, Filter, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import {
  CATEGORIES,
  CATEGORY_MAP,
  formatFullDate,
  formatMoney,
  getExpenseDisplayStatus,
} from '../store/constants.js';

export default function Expenses({
  expenses,
  groups,
  groupMap,
  currency,
  searchQuery,
  onToggleSettled,
  onEditExpense,
  onDeleteExpense,
  onOpenAddExpense,
}) {
  const [filterOpen, setFilterOpen] = useState(false);
  const [groupFilter, setGroupFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [sortBy, setSortBy] = useState('date-desc');

  const q = searchQuery.trim().toLowerCase();
  const activeFilters =
    (groupFilter !== 'all' ? 1 : 0) +
    (statusFilter !== 'all' ? 1 : 0) +
    (categoryFilter !== 'all' ? 1 : 0) +
    (sortBy !== 'date-desc' ? 1 : 0);

  const filteredRows = useMemo(() => {
    const rows = expenses.filter((exp) => {
      if (groupFilter !== 'all' && exp.groupId !== groupFilter) return false;
      if (categoryFilter !== 'all' && exp.category !== categoryFilter) return false;
      if (statusFilter !== 'all') {
        const display = getExpenseDisplayStatus(exp);
        if (statusFilter === 'settled' && exp.status !== 'settled') return false;
        if (statusFilter === 'pending' && exp.status !== 'pending') return false;
        if (statusFilter === 'you-owe' && display.key !== 'you-owe') return false;
        if (statusFilter === 'owed-to-you' && display.key !== 'owed-to-you') return false;
      }
      if (q) {
        const groupName = groupMap[exp.groupId]?.name || '';
        const catLabel = CATEGORY_MAP[exp.category]?.label || '';
        const matches =
          exp.name.toLowerCase().includes(q) ||
          groupName.toLowerCase().includes(q) ||
          exp.paidBy.toLowerCase().includes(q) ||
          catLabel.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });

    rows.sort((a, b) => {
      if (sortBy === 'date-asc') return (a.date || '').localeCompare(b.date || '');
      if (sortBy === 'amount-desc') return b.amount - a.amount;
      if (sortBy === 'amount-asc') return a.amount - b.amount;
      return (b.date || '').localeCompare(a.date || '');
    });

    return rows;
  }, [expenses, groupMap, groupFilter, statusFilter, categoryFilter, sortBy, q]);

  const resetFilters = () => {
    setGroupFilter('all');
    setStatusFilter('all');
    setCategoryFilter('all');
    setSortBy('date-desc');
  };

  return (
    <section className="panel full-panel">
      <div className="panel-header">
        <div>
          <h2>All expenses</h2>
          <p>
            Showing {filteredRows.length} of {expenses.length} expense{expenses.length === 1 ? '' : 's'}
          </p>
        </div>
        <div className="header-actions">
          <button
            className={`secondary-button ${filterOpen || activeFilters > 0 ? 'is-active' : ''}`}
            type="button"
            onClick={() => setFilterOpen((prev) => !prev)}
          >
            <Filter size={16} />
            Filter{activeFilters > 0 ? ` (${activeFilters})` : ''}
          </button>
        </div>
      </div>

      {filterOpen && (
        <div className="filter-bar">
          <label>
            Group
            <select value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)}>
              <option value="all">All groups</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Status
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">All statuses</option>
              <option value="you-owe">You owe</option>
              <option value="owed-to-you">Owed to you</option>
              <option value="pending">Pending</option>
              <option value="settled">Settled</option>
            </select>
          </label>
          <label>
            Category
            <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
              <option value="all">All categories</option>
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Sort
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
              <option value="date-desc">Newest first</option>
              <option value="date-asc">Oldest first</option>
              <option value="amount-desc">Highest amount</option>
              <option value="amount-asc">Lowest amount</option>
            </select>
          </label>
          {activeFilters > 0 && (
            <button className="text-button filter-reset" type="button" onClick={resetFilters}>
              <RotateCcw size={14} /> Reset
            </button>
          )}
        </div>
      )}

      <div className="table-wrap">
        {filteredRows.length === 0 ? (
          <div className="empty-state">
            <p>
              {expenses.length === 0
                ? 'No expenses yet. Add your first shared expense.'
                : 'No expenses match your current search or filters.'}
            </p>
            {expenses.length === 0 ? (
              <button className="primary-button" type="button" onClick={onOpenAddExpense}>
                Add expense
              </button>
            ) : (
              activeFilters > 0 && (
                <button className="secondary-button" type="button" onClick={resetFilters}>
                  Clear filters
                </button>
              )
            )}
          </div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Expense</th>
                <th>Group</th>
                <th>Date</th>
                <th>Paid by</th>
                <th className="align-right">Amount</th>
                <th className="align-right">Status</th>
                <th className="align-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.map((exp) => {
                const cat = CATEGORY_MAP[exp.category] || CATEGORY_MAP.other;
                const Icon = cat.icon;
                const groupName = groupMap[exp.groupId]?.name || 'Unassigned';
                const statusInfo = getExpenseDisplayStatus(exp);
                const isSettled = exp.status === 'settled';
                return (
                  <tr key={exp.id}>
                    <td>
                      <div className="expense-name">
                        <span className="expense-icon">
                          <Icon size={18} />
                        </span>
                        <div>
                          <strong>{exp.name}</strong>
                          <span>{cat.label}</span>
                        </div>
                      </div>
                    </td>
                    <td>{groupName}</td>
                    <td>{formatFullDate(exp.date)}</td>
                    <td>{exp.paidBy}</td>
                    <td className="align-right amount">{formatMoney(exp.amount, currency)}</td>
                    <td className="align-right">
                      <span className={`status ${statusInfo.className}`}>{statusInfo.label}</span>
                    </td>
                    <td className="align-right">
                      <div className="row-actions">
                        <button
                          className={`icon-action ${isSettled ? 'is-settled' : ''}`}
                          type="button"
                          title={isSettled ? 'Reopen expense' : 'Mark as settled'}
                          aria-label={isSettled ? `Reopen ${exp.name}` : `Settle ${exp.name}`}
                          onClick={() => onToggleSettled(exp.id)}
                        >
                          <CheckCircle2 size={16} />
                        </button>
                        <button
                          className="icon-action"
                          type="button"
                          title="Edit expense"
                          aria-label={`Edit ${exp.name}`}
                          onClick={() => onEditExpense(exp)}
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          className="icon-action danger"
                          type="button"
                          title="Delete expense"
                          aria-label={`Delete ${exp.name}`}
                          onClick={() => onDeleteExpense(exp.id)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
