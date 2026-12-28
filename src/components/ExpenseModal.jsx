import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { CATEGORIES, formatMoney, todayIsoDate } from '../store/constants.js';

export default function ExpenseModal({
  open,
  onClose,
  groups,
  currency,
  initialExpense,
  defaultGroupId,
  onSave,
  onOpenCreateGroup,
}) {
  const isEditing = Boolean(initialExpense);
  const initialGroup =
    groups.find((g) => g.id === (initialExpense?.groupId || defaultGroupId)) || groups[0];

  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [groupId, setGroupId] = useState(initialGroup?.id || '');
  const [paidBy, setPaidBy] = useState('You');
  const [category, setCategory] = useState('dining');
  const [status, setStatus] = useState('open');
  const [date, setDate] = useState(todayIsoDate());
  const [splitAmong, setSplitAmong] = useState(initialGroup?.members || ['You']);

  useEffect(() => {
    if (!open) return;
    const grp =
      groups.find((g) => g.id === (initialExpense?.groupId || defaultGroupId)) || groups[0];
    setName(initialExpense?.name || '');
    setAmount(initialExpense ? String(initialExpense.amount) : '');
    setGroupId(grp?.id || '');
    setPaidBy(initialExpense?.paidBy || 'You');
    setCategory(initialExpense?.category || 'dining');
    setStatus(initialExpense?.status || 'open');
    setDate(initialExpense?.date || todayIsoDate());
    setSplitAmong(
      initialExpense?.splitAmong?.length ? initialExpense.splitAmong : grp?.members || ['You'],
    );
  }, [open, initialExpense, defaultGroupId, groups]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  if (groups.length === 0) {
    return (
      <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
        <div
          className="expense-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="expense-title"
          onMouseDown={(event) => event.stopPropagation()}
        >
          <div className="modal-header">
            <div>
              <span className="eyebrow">NEW EXPENSE</span>
              <h2 id="expense-title">Create a group first</h2>
            </div>
            <button className="icon-button" type="button" aria-label="Close" onClick={onClose}>
              <X size={18} />
            </button>
          </div>
          <p className="muted-note" style={{ textAlign: 'left', marginBottom: 20 }}>
            Expenses belong to a group. Create your first group to start logging and splitting expenses.
          </p>
          <div className="modal-actions">
            <button className="secondary-button" type="button" onClick={onClose}>
              Cancel
            </button>
            <button
              className="primary-button"
              type="button"
              onClick={() => {
                onClose();
                onOpenCreateGroup?.();
              }}
            >
              Create group
            </button>
          </div>
        </div>
      </div>
    );
  }

  const selectedGroup = groups.find((g) => g.id === groupId) || groups[0];
  const members = selectedGroup?.members || ['You'];
  const numericAmount = Number(amount);
  const perPerson =
    Number.isFinite(numericAmount) && numericAmount > 0 && splitAmong.length > 0
      ? numericAmount / splitAmong.length
      : 0;

  const handleGroupChange = (nextGroupId) => {
    setGroupId(nextGroupId);
    const nextGroup = groups.find((g) => g.id === nextGroupId);
    if (nextGroup) {
      setSplitAmong(nextGroup.members);
      if (!nextGroup.members.includes(paidBy)) {
        setPaidBy('You');
      }
    }
  };

  const toggleMember = (member) => {
    setSplitAmong((prev) => {
      if (prev.includes(member)) {
        if (prev.length === 1) return prev;
        return prev.filter((m) => m !== member);
      }
      return [...prev, member];
    });
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!name.trim() || !Number.isFinite(numericAmount) || numericAmount <= 0) return;
    onSave(
      {
        name,
        amount: numericAmount,
        groupId: selectedGroup.id,
        paidBy,
        category,
        status,
        date,
        splitAmong,
      },
      initialExpense?.id,
    );
    onClose();
  };

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <div
        className="expense-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="expense-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <span className="eyebrow">{isEditing ? 'EDIT EXPENSE' : 'NEW EXPENSE'}</span>
            <h2 id="expense-title">{isEditing ? 'Edit expense' : 'Add an expense'}</h2>
          </div>
          <button className="icon-button" type="button" aria-label="Close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <label>
            Expense name
            <input
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Dinner and drinks"
            />
          </label>

          <div className="form-grid">
            <label>
              Amount ({currency})
              <input
                required
                type="number"
                min="0.01"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
              />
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

          <div className="form-grid">
            <label>
              Group
              <select value={groupId} onChange={(e) => handleGroupChange(e.target.value)}>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Category
              <select value={category} onChange={(e) => setCategory(e.target.value)}>
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="form-grid">
            <label>
              Paid by
              <select value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
                {members.map((member) => (
                  <option key={member} value={member}>
                    {member}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Status
              <select value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="open">Unsettled (active)</option>
                <option value="pending">Pending split</option>
                <option value="settled">Settled</option>
              </select>
            </label>
          </div>

          <div className="split-field">
            <div className="split-header">
              <span>Split equally among ({splitAmong.length})</span>
              {perPerson > 0 && (
                <strong>{formatMoney(perPerson, currency)} / person</strong>
              )}
            </div>
            <div className="chip-group">
              {members.map((member) => {
                const active = splitAmong.includes(member);
                return (
                  <button
                    key={member}
                    type="button"
                    className={`chip-toggle ${active ? 'active' : ''}`}
                    onClick={() => toggleMember(member)}
                    aria-pressed={active}
                  >
                    {member}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="modal-actions">
            <button className="secondary-button" type="button" onClick={onClose}>
              Cancel
            </button>
            <button className="primary-button" type="submit">
              {isEditing ? 'Save changes' : 'Save expense'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
