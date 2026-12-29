import React, { useMemo, useState } from 'react';
import { Filter, Pencil, ReceiptText, Repeat, RotateCcw, Trash2 } from 'lucide-react';
import {
  formatFullDate,
  formatMinorMoney,
} from '../store/constants.js';

export default function Expenses({
  expenses,
  rooms,
  searchQuery,
  onEditExpense,
  onDeleteExpense,
  onOpenAddExpense,
}) {
  const [filterOpen, setFilterOpen] = useState(false);
  const [roomFilter, setRoomFilter] = useState('all');
  const [splitFilter, setSplitFilter] = useState('all');
  const [sortBy, setSortBy] = useState('date-desc');

  const q = searchQuery.trim().toLowerCase();
  const activeFilters =
    (roomFilter !== 'all' ? 1 : 0) +
    (splitFilter !== 'all' ? 1 : 0) +
    (sortBy !== 'date-desc' ? 1 : 0);

  const filteredRows = useMemo(() => {
    const rows = expenses.filter((exp) => {
      if (roomFilter !== 'all' && exp.roomId !== roomFilter) return false;
      if (splitFilter !== 'all' && exp.splitType !== splitFilter) return false;
      if (q) {
        return (
          exp.title.toLowerCase().includes(q) ||
          exp.roomName.toLowerCase().includes(q) ||
          exp.paidByName.toLowerCase().includes(q)
        );
      }
      return true;
    });

    rows.sort((a, b) => {
      if (sortBy === 'date-asc') return new Date(a.createdAt) - new Date(b.createdAt);
      if (sortBy === 'amount-desc') return b.totalBaseAmount - a.totalBaseAmount;
      if (sortBy === 'amount-asc') return a.totalBaseAmount - b.totalBaseAmount;
      return new Date(b.createdAt) - new Date(a.createdAt);
    });

    return rows;
  }, [expenses, roomFilter, splitFilter, sortBy, q]);

  const resetFilters = () => {
    setRoomFilter('all');
    setSplitFilter('all');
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
        <button
          className={`secondary-button ${filterOpen || activeFilters > 0 ? 'is-active' : ''}`}
          type="button"
          onClick={() => setFilterOpen((prev) => !prev)}
        >
          <Filter size={16} />
          Filter{activeFilters > 0 ? ` (${activeFilters})` : ''}
        </button>
      </div>

      {filterOpen && (
        <div className="filter-bar">
          <label>
            Room
            <select value={roomFilter} onChange={(e) => setRoomFilter(e.target.value)}>
              <option value="all">All rooms</option>
              {rooms.map((r) => (
                <option key={r._id} value={r._id}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Split type
            <select value={splitFilter} onChange={(e) => setSplitFilter(e.target.value)}>
              <option value="all">All splits</option>
              <option value="equal">Equal</option>
              <option value="percentage">Percentage</option>
              <option value="exact">Custom exact</option>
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
                ? 'No expenses yet. Create a room and add your first expense.'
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
                <th>Room</th>
                <th>Date</th>
                <th>Paid by</th>
                <th className="align-right">Amount</th>
                <th className="align-right">Split</th>
                <th className="align-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.map((exp) => (
                <tr key={exp._id}>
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
                        <span>
                          {exp.editHistory?.length
                            ? `Edited ${exp.editHistory.length}×`
                            : `${exp.splits?.length || 0} participants`}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td>{exp.roomName}</td>
                  <td>{formatFullDate(exp.date || exp.createdAt)}</td>
                  <td>{exp.paidByName}</td>
                  <td className="align-right amount">
                    {formatMinorMoney(exp.totalBaseAmount, exp.currency)}
                  </td>
                  <td className="align-right">
                    <span className="status pending">{exp.splitType}</span>
                  </td>
                  <td className="align-right">
                    <div className="row-actions">
                      <button
                        className="icon-action"
                        type="button"
                        title="Edit expense"
                        aria-label={`Edit ${exp.title}`}
                        onClick={() => onEditExpense(exp)}
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        className="icon-action danger"
                        type="button"
                        title="Delete expense"
                        aria-label={`Delete ${exp.title}`}
                        onClick={() => onDeleteExpense(exp.roomId, exp._id)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
