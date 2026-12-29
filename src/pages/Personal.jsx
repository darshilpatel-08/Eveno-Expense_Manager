import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Pause,
  Pencil,
  Play,
  Plus,
  Repeat,
  Tag,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  CURRENCIES,
  formatFullDate,
  formatMinorMoney,
  formatMoney,
  fromMinorUnits,
} from '../store/constants.js';

const SUGGESTED_EXPENSE_CATEGORIES = [
  'Food & Dining',
  'Groceries',
  'Transport',
  'Utilities & Bills',
  'Shopping',
  'Entertainment',
  'Health',
  'Other',
];

const SUGGESTED_INCOME_CATEGORIES = [
  'Salary',
  'Freelance',
  'Pocket Money',
  'Refund',
  'Bonus',
  'Investment',
  'Other Income',
];

function todayInputDate() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function PersonalPage({
  items,
  recurringItems = [],
  currency,
  searchQuery,
  onAdd,
  onUpdate,
  onDelete,
  onAddRecurring,
  onUpdateRecurring,
  onDeleteRecurring,
  onRunDueRecurring,
  onShowToast,
}) {
  const [typeFilter, setTypeFilter] = useState('all'); // 'all' | 'expense' | 'income'
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [showByCategory, setShowByCategory] = useState(false);
  const [showRecurring, setShowRecurring] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);

  const [entryType, setEntryType] = useState('expense');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [itemCurrency, setItemCurrency] = useState(currency || 'INR');
  const [categoryChoice, setCategoryChoice] = useState('Food & Dining');
  const [customCategory, setCustomCategory] = useState('');
  const [date, setDate] = useState(todayInputDate());
  const [note, setNote] = useState('');
  const [repeatEnabled, setRepeatEnabled] = useState(false);
  const [intervalValue, setIntervalValue] = useState('1');
  const [intervalUnit, setIntervalUnit] = useState('months');
  const [endDate, setEndDate] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const q = searchQuery.trim().toLowerCase();

  // Compute totals (expenses, income, net)
  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const item of items) {
      const val = fromMinorUnits(item.baseAmount, item.currency);
      if (item.type === 'income') {
        income += val;
      } else {
        expense += val;
      }
    }
    return {
      income,
      expense,
      net: income - expense,
    };
  }, [items]);

  // Build category blocks ONLY for categories with >= 1 transaction
  const categoryBlocks = useMemo(() => {
    const map = new Map();
    for (const item of items) {
      const catName = String(item.category || 'Other').trim() || 'Other';
      const val = fromMinorUnits(item.baseAmount, item.currency);
      const isIncome = item.type === 'income';
      const existing = map.get(catName) || {
        name: catName,
        count: 0,
        expenseTotal: 0,
        incomeTotal: 0,
        net: 0,
      };
      existing.count += 1;
      if (isIncome) {
        existing.incomeTotal += val;
        existing.net += val;
      } else {
        existing.expenseTotal += val;
        existing.net -= val;
      }
      map.set(catName, existing);
    }
    return Array.from(map.values())
      .filter((block) => block.count >= 1)
      .sort((a, b) => (b.expenseTotal + b.incomeTotal) - (a.expenseTotal + a.incomeTotal));
  }, [items]);

  // Merge suggested categories with any custom categories the user already created
  const availableCategories = useMemo(() => {
    const base =
      entryType === 'income' ? SUGGESTED_INCOME_CATEGORIES : SUGGESTED_EXPENSE_CATEGORIES;
    const fromData = items
      .filter((i) => (i.type || 'expense') === entryType)
      .map((i) => i.category)
      .filter(Boolean);
    return Array.from(new Set([...base, ...fromData]));
  }, [entryType, items]);

  const filtered = useMemo(
    () =>
      items.filter((item) => {
        const itemType = item.type || 'expense';
        if (typeFilter !== 'all' && itemType !== typeFilter) return false;
        if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
        if (q) {
          return (
            item.title.toLowerCase().includes(q) ||
            (item.category || '').toLowerCase().includes(q) ||
            (item.note || '').toLowerCase().includes(q)
          );
        }
        return true;
      }),
    [items, typeFilter, categoryFilter, q],
  );

  const openAdd = (defaultType = 'expense') => {
    setEditing(null);
    setEntryType(defaultType);
    setTitle('');
    setAmount('');
    setItemCurrency(currency || 'INR');
    setCategoryChoice(defaultType === 'income' ? 'Salary' : 'Food & Dining');
    setCustomCategory('');
    setDate(todayInputDate());
    setNote('');
    setRepeatEnabled(false);
    setIntervalValue('1');
    setIntervalUnit('months');
    setEndDate('');
    setError('');
    setModalOpen(true);
  };

  const openEdit = (item) => {
    const t = item.type || 'expense';
    setEditing(item);
    setEntryType(t);
    setTitle(item.title);
    setAmount(String(fromMinorUnits(item.baseAmount, item.currency)));
    setItemCurrency(item.currency || currency || 'INR');
    const existingList =
      t === 'income' ? SUGGESTED_INCOME_CATEGORIES : SUGGESTED_EXPENSE_CATEGORIES;
    if (existingList.includes(item.category)) {
      setCategoryChoice(item.category);
      setCustomCategory('');
    } else {
      setCategoryChoice('__custom__');
      setCustomCategory(item.category || '');
    }
    setDate(item.date ? new Date(item.date).toISOString().slice(0, 10) : todayInputDate());
    setNote(item.note || '');
    setError('');
    setModalOpen(true);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    const num = Number(amount);
    if (!title.trim() || !Number.isFinite(num) || num <= 0) {
      setError('Enter a valid title and amount greater than 0.');
      return;
    }

    const finalCategory =
      categoryChoice === '__custom__' ? customCategory.trim() : categoryChoice;
    if (!finalCategory) {
      setError('Please enter a custom category name.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        type: entryType,
        title: title.trim(),
        amount: num,
        currency: itemCurrency,
        category: finalCategory,
        date,
        note: note.trim(),
      };
      if (editing) {
        await onUpdate(editing._id, payload);
      } else if (repeatEnabled && onAddRecurring) {
        await onAddRecurring({
          ...payload,
          intervalValue: Math.max(1, parseInt(intervalValue, 10) || 1),
          intervalUnit,
          startDate: date,
          endDate: endDate || null,
        });
      } else {
        await onAdd(payload);
      }
      setModalOpen(false);
    } catch (err) {
      setError(err.message || 'Failed to save entry.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      await onDelete(id);
    } catch (err) {
      onShowToast(err.message || 'Failed to delete entry', 'info');
    }
  };

  return (
    <>
      <section className="summary-grid four-col" aria-label="Personal cashflow summary">
        <article className="summary-card">
          <div className="card-label">
            <span>Total income</span>
            <span className="metric-badge positive">Inflow</span>
          </div>
          <div>
            <strong className={totals.income > 0 ? 'positive' : ''}>
              {totals.income > 0 ? '+' : ''}
              {formatMoney(totals.income, currency)}
            </strong>
            <p>Salary, freelance, refunds, etc.</p>
          </div>
        </article>

        <article className="summary-card">
          <div className="card-label">
            <span>Total expenses</span>
            <span className="metric-badge negative-badge">Outflow</span>
          </div>
          <div>
            <strong className={totals.expense > 0 ? 'negative' : ''}>
              {formatMoney(totals.expense, currency)}
            </strong>
            <p>Overall personal spending</p>
          </div>
        </article>

        <article className="summary-card">
          <div className="card-label">
            <span>Net balance</span>
            <span className={`metric-badge ${totals.net >= 0 ? 'positive' : 'negative-badge'}`}>
              {totals.net >= 0 ? 'Surplus' : 'Net expense'}
            </span>
          </div>
          <div>
            <strong className={totals.net > 0 ? 'positive' : totals.net < 0 ? 'negative' : ''}>
              {totals.net > 0 ? '+' : ''}
              {formatMoney(totals.net, currency)}
            </strong>
            <p>Income minus personal expenses</p>
          </div>
        </article>

        <article className="summary-card">
          <div className="card-label">
            <span>Categories</span>
            <span className="metric-badge">{items.length} entries</span>
          </div>
          <div>
            <strong>{categoryBlocks.length}</strong>
            <p>Active categories with transactions</p>
          </div>
        </article>
      </section>

      {showByCategory && categoryBlocks.length > 0 && (
        <section className="category-blocks-section" aria-label="Expenses by category">
          <div className="category-blocks-header">
            <h2>By category</h2>
            {categoryFilter !== 'all' && (
              <button
                type="button"
                className="text-button"
                onClick={() => setCategoryFilter('all')}
              >
                Show all categories
              </button>
            )}
          </div>
          <div className="category-blocks-grid">
            {categoryBlocks.map((block) => {
              const isSelected = categoryFilter === block.name;
              return (
                <button
                  key={block.name}
                  type="button"
                  className={`category-block ${isSelected ? 'active' : ''}`}
                  onClick={() =>
                    setCategoryFilter((prev) => (prev === block.name ? 'all' : block.name))
                  }
                >
                  <div className="category-block-top">
                    <span className="category-block-icon">
                      <Tag size={15} />
                    </span>
                    <span className="metric-badge">
                      {block.count} txn{block.count === 1 ? '' : 's'}
                    </span>
                  </div>
                  <strong>{block.name}</strong>
                  <div className="category-block-amounts">
                    {block.expenseTotal > 0 && (
                      <small className="negative">
                        -{formatMoney(block.expenseTotal, currency)}
                      </small>
                    )}
                    {block.incomeTotal > 0 && (
                      <small className="positive">
                        +{formatMoney(block.incomeTotal, currency)}
                      </small>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <section className="panel full-panel">
        <div className="panel-header">
          <div>
            <h2>Personal ledger</h2>
            <p>Only visible to you — track expenses &amp; income separately from rooms</p>
          </div>
          <div className="header-actions">
            {categoryBlocks.length > 0 && (
              <button
                type="button"
                className={`secondary-button ${showByCategory ? 'is-active' : ''}`}
                onClick={() => {
                  setShowByCategory((prev) => {
                    if (prev) setCategoryFilter('all');
                    return !prev;
                  });
                }}
              >
                <Tag size={15} />
                {showByCategory ? 'Hide categories' : 'By category'}
              </button>
            )}
            <button
              type="button"
              className={`secondary-button ${showRecurring ? 'is-active' : ''}`}
              onClick={() => setShowRecurring((prev) => !prev)}
            >
              <Repeat size={15} />
              Recurring ({recurringItems.length})
            </button>
            <div className="tab-pills" role="tablist" aria-label="Filter by type">
              {[
                { id: 'all', label: 'All' },
                { id: 'expense', label: 'Expenses' },
                { id: 'income', label: 'Income' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={typeFilter === t.id}
                  className={`tab-pill ${typeFilter === t.id ? 'active' : ''}`}
                  onClick={() => setTypeFilter(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <button
              className="secondary-button"
              type="button"
              onClick={() => openAdd('income')}
            >
              <ArrowDownLeft size={16} /> Add income
            </button>
            <button
              className="primary-button"
              type="button"
              onClick={() => openAdd('expense')}
            >
              <Plus size={16} /> Add expense
            </button>
          </div>
        </div>

        {showRecurring && (
          <div className="recurring-inline-panel">
            {recurringItems.length === 0 ? (
              <div className="empty-state" style={{ padding: '20px' }}>
                <p>No recurring personal expenses or income yet. Toggle &ldquo;Repeat automatically&rdquo; when adding an entry.</p>
              </div>
            ) : (
              <div className="balance-list">
                {recurringItems.map((rule) => {
                  const isInc = rule.type === 'income';
                  const intervalLabel = `Every ${rule.intervalValue} ${rule.intervalValue === 1 ? rule.intervalUnit.replace(/s$/, '') : rule.intervalUnit}`;
                  return (
                    <div key={rule._id} className="member-balance-row recurring-row">
                      <span>
                        <strong>
                          {rule.title}{' '}
                          <span className={`recurring-badge ${rule.isActive ? '' : 'paused'}`}>
                            {rule.isActive ? 'Active' : 'Paused'}
                          </span>
                        </strong>
                        <small>
                          {isInc ? 'Income' : 'Expense'} · {rule.category} · {intervalLabel} · Next due {formatFullDate(rule.nextRunDate)}
                          {rule.endDate ? ` · Ends ${formatFullDate(rule.endDate)}` : ''}
                        </small>
                      </span>
                      <div className="member-right">
                        <b className={isInc ? 'positive' : ''}>
                          {isInc ? '+' : '-'}
                          {formatMinorMoney(rule.baseAmount, rule.currency)}
                        </b>
                        <button
                          type="button"
                          className="icon-action"
                          title={rule.isActive ? 'Pause' : 'Resume'}
                          onClick={() =>
                            onUpdateRecurring(rule._id, { isActive: !rule.isActive })
                          }
                        >
                          {rule.isActive ? <Pause size={15} /> : <Play size={15} />}
                        </button>
                        <button
                          type="button"
                          className="icon-action danger"
                          title="Delete"
                          onClick={() => onDeleteRecurring(rule._id)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  );
                })}
                <div className="recurring-footer">
                  <button
                    type="button"
                    className="secondary-button btn-sm"
                    onClick={onRunDueRecurring}
                  >
                    <Repeat size={14} /> Run due now
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="table-wrap">
          {filtered.length === 0 ? (
            <div className="empty-state">
              <p>
                {items.length === 0
                  ? 'No personal transactions yet. Add an expense or income to see your category blocks and net cashflow.'
                  : 'No transactions match your current filter.'}
              </p>
              {items.length === 0 && (
                <div className="header-actions">
                  <button className="secondary-button" type="button" onClick={() => openAdd('income')}>
                    <ArrowDownLeft size={16} /> Add income
                  </button>
                  <button className="primary-button" type="button" onClick={() => openAdd('expense')}>
                    <Plus size={16} /> Add expense
                  </button>
                </div>
              )}
            </div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Category</th>
                  <th>Date</th>
                  <th>Note</th>
                  <th className="align-right">Amount</th>
                  <th className="align-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => {
                  const isIncome = item.type === 'income';
                  return (
                    <tr key={item._id}>
                      <td>
                        <div className="expense-name">
                          <span className={`expense-icon ${isIncome ? 'income-icon' : ''}`}>
                            {isIncome ? <ArrowDownLeft size={17} /> : <ArrowUpRight size={17} />}
                          </span>
                          <div>
                            <strong>
                              {item.title}
                              {item.recurringId && (
                                <span className="recurring-badge">
                                  <Repeat size={10} /> Recurring
                                </span>
                              )}
                            </strong>
                            <span>{isIncome ? 'Income' : 'Expense'}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className={`status ${isIncome ? 'settled' : 'pending'}`}>
                          {item.category || 'Other'}
                        </span>
                      </td>
                      <td>{formatFullDate(item.date)}</td>
                      <td>{item.note || '—'}</td>
                      <td className={`align-right amount ${isIncome ? 'positive' : ''}`}>
                        {isIncome ? '+' : '-'}
                        {formatMinorMoney(item.baseAmount, item.currency)}
                      </td>
                      <td className="align-right">
                        <div className="row-actions">
                          <button
                            type="button"
                            className="icon-action"
                            title="Edit"
                            onClick={() => openEdit(item)}
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            type="button"
                            className="icon-action danger"
                            title="Delete"
                            onClick={() => handleDelete(item._id)}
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

      {modalOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={() => setModalOpen(false)}>
          <div
            className="expense-modal"
            role="dialog"
            aria-modal="true"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <span className="eyebrow">
                  {entryType === 'income' ? 'PERSONAL INCOME' : 'PERSONAL EXPENSE'}
                </span>
                <h2>
                  {editing
                    ? `Edit ${entryType}`
                    : entryType === 'income'
                      ? 'Add income'
                      : 'Add personal expense'}
                </h2>
              </div>
              <button
                className="icon-button"
                type="button"
                aria-label="Close"
                onClick={() => setModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            {error && (
              <div className="auth-error" role="alert" style={{ marginBottom: 14 }}>
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit}>
              <div className="auth-tabs" role="tablist" aria-label="Transaction type">
                <button
                  type="button"
                  role="tab"
                  aria-selected={entryType === 'expense'}
                  className={entryType === 'expense' ? 'active' : ''}
                  onClick={() => {
                    setEntryType('expense');
                    if (categoryChoice !== '__custom__') setCategoryChoice('Food & Dining');
                  }}
                >
                  <Wallet size={14} style={{ marginRight: 6, verticalAlign: '-2px' }} />
                  Expense
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={entryType === 'income'}
                  className={entryType === 'income' ? 'active' : ''}
                  onClick={() => {
                    setEntryType('income');
                    if (categoryChoice !== '__custom__') setCategoryChoice('Salary');
                  }}
                >
                  <ArrowDownLeft size={14} style={{ marginRight: 6, verticalAlign: '-2px' }} />
                  Income
                </button>
              </div>

              <label>
                Title
                <input
                  required
                  autoFocus
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    entryType === 'income'
                      ? 'e.g. Monthly salary, Freelance payment'
                      : 'e.g. Metro pass, Coffee, Pharmacy'
                  }
                />
              </label>

              <div className="form-grid">
                <label>
                  Amount
                  <input
                    required
                    type="number"
                    min={itemCurrency === 'JPY' ? '1' : '0.01'}
                    step={itemCurrency === 'JPY' ? '1' : '0.01'}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0.00"
                  />
                </label>
                <label>
                  Currency
                  <select value={itemCurrency} onChange={(e) => setItemCurrency(e.target.value)}>
                    {Object.values(CURRENCIES).map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="form-grid">
                <label>
                  Category
                  <select
                    value={categoryChoice}
                    onChange={(e) => setCategoryChoice(e.target.value)}
                  >
                    {availableCategories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                    <option value="__custom__">+ Custom category...</option>
                  </select>
                </label>
                <label>
                  Date
                  <input
                    required
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                  />
                </label>
              </div>

              {categoryChoice === '__custom__' && (
                <label>
                  New category name
                  <input
                    required
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value)}
                    placeholder="e.g. Gym, Subscriptions, Tuition"
                    maxLength={40}
                  />
                </label>
              )}

              <label>
                Note (optional)
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Optional details"
                />
              </label>

              {!editing && (
                <div className="repeat-box">
                  <label className="repeat-toggle">
                    <input
                      type="checkbox"
                      checked={repeatEnabled}
                      onChange={(e) => setRepeatEnabled(e.target.checked)}
                    />
                    <span>Repeat {entryType} automatically</span>
                  </label>
                  {repeatEnabled && (
                    <div className="repeat-fields">
                      <div className="form-grid">
                        <label>
                          Repeat every
                          <input
                            type="number"
                            min="1"
                            step="1"
                            value={intervalValue}
                            onChange={(e) => setIntervalValue(e.target.value)}
                          />
                        </label>
                        <label>
                          Unit
                          <select
                            value={intervalUnit}
                            onChange={(e) => setIntervalUnit(e.target.value)}
                          >
                            <option value="days">Days</option>
                            <option value="weeks">Weeks</option>
                            <option value="months">Months</option>
                            <option value="years">Years</option>
                          </select>
                        </label>
                      </div>
                      <label>
                        End date (optional)
                        <input
                          type="date"
                          min={date}
                          value={endDate}
                          onChange={(e) => setEndDate(e.target.value)}
                        />
                      </label>
                    </div>
                  )}
                </div>
              )}

              <div className="modal-actions">
                <button
                  className="secondary-button"
                  type="button"
                  onClick={() => setModalOpen(false)}
                  disabled={submitting}
                >
                  Cancel
                </button>
                <button className="primary-button" type="submit" disabled={submitting}>
                  {submitting ? 'Saving...' : editing ? 'Save changes' : `Save ${entryType}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
