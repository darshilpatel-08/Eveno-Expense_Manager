import React, { useEffect, useState } from 'react';
import { Users, Wallet, X } from 'lucide-react';
import { CURRENCIES, formatMoney, fromMinorUnits } from '../store/constants.js';

const SUGGESTED_PERSONAL_CATEGORIES = [
  'Food & Dining',
  'Groceries',
  'Transport',
  'Utilities & Bills',
  'Shopping',
  'Entertainment',
  'Health',
  'Other',
];

function todayInputDate() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getDefaultPayerId(room, currentUserId) {
  const activeMembers = (room?.members || []).filter((m) => m.isActive);
  if (currentUserId) {
    const mine = activeMembers.find(
      (m) => m.userId && String(m.userId) === String(currentUserId),
    );
    if (mine) return String(mine._id);
  }
  return activeMembers[0] ? String(activeMembers[0]._id) : '';
}

export default function ExpenseModal({
  open,
  onClose,
  rooms,
  personalExpenses = [],
  currentUserId = null,
  defaultCurrency = 'INR',
  initialExpense,
  defaultRoomId,
  defaultMode = 'room',
  onSave,
  onSavePersonal,
  onSaveRecurringRoom,
  onSaveRecurringPersonal,
  onOpenCreateRoom,
}) {
  const isEditing = Boolean(initialExpense);
  const initialRoom =
    rooms.find((r) => r._id === (initialExpense?.roomId || defaultRoomId)) || rooms[0];

  const [destination, setDestination] = useState(defaultMode); // 'room' | 'personal'
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayInputDate());
  const [roomId, setRoomId] = useState('');
  const [paidBy, setPaidBy] = useState('');
  const [splitType, setSplitType] = useState('equal');
  const [participantIds, setParticipantIds] = useState([]);
  const [percentages, setPercentages] = useState({});
  const [exactAmounts, setExactAmounts] = useState({});
  const [summary, setSummary] = useState('');

  // Personal fields
  const [personalCurrency, setPersonalCurrency] = useState(defaultCurrency || 'INR');
  const [categoryChoice, setCategoryChoice] = useState('Food & Dining');
  const [customCategory, setCustomCategory] = useState('');
  const [note, setNote] = useState('');

  // Recurring fields
  const [repeatEnabled, setRepeatEnabled] = useState(false);
  const [intervalValue, setIntervalValue] = useState('1');
  const [intervalUnit, setIntervalUnit] = useState('months');
  const [endDate, setEndDate] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;

    const nextDestination = isEditing
      ? 'room'
      : rooms.length === 0
        ? 'personal'
        : defaultMode;
    setDestination(nextDestination);

    const room =
      rooms.find((r) => r._id === (initialExpense?.roomId || defaultRoomId)) || rooms[0];

    setTitle(initialExpense?.title || '');
    setDate(
      initialExpense?.date
        ? new Date(initialExpense.date).toISOString().slice(0, 10)
        : initialExpense?.createdAt
          ? new Date(initialExpense.createdAt).toISOString().slice(0, 10)
          : todayInputDate(),
    );
    setSummary('');
    setPersonalCurrency(defaultCurrency || 'INR');
    setCategoryChoice('Food & Dining');
    setCustomCategory('');
    setNote('');
    setRepeatEnabled(false);
    setIntervalValue('1');
    setIntervalUnit('months');
    setEndDate('');
    setError('');
    setSubmitting(false);

    if (!room) {
      setAmount('');
      return;
    }

    const activeMembers = room.members.filter((m) => m.isActive);
    const activeIds = activeMembers.map((m) => String(m._id));
    const roomCurrency = initialExpense?.currency || room.currency;

    setAmount(
      initialExpense
        ? String(fromMinorUnits(initialExpense.totalBaseAmount, roomCurrency))
        : '',
    );
    setRoomId(room._id);
    setPaidBy(
      initialExpense?.paidBy
        ? String(initialExpense.paidBy)
        : getDefaultPayerId(room, currentUserId),
    );
    setSplitType(
      initialExpense?.splitType === 'percentage' || initialExpense?.splitType === 'exact'
        ? initialExpense.splitType
        : 'equal',
    );

    if (initialExpense?.splits?.length) {
      const ids = initialExpense.splits.map((s) => String(s.memberId));
      setParticipantIds(ids);
      const pctMap = {};
      const exactMap = {};
      for (const s of initialExpense.splits) {
        const sid = String(s.memberId);
        if (s.percentage !== undefined && s.percentage !== null) {
          pctMap[sid] = String(s.percentage);
        }
        exactMap[sid] = String(fromMinorUnits(s.baseAmount, roomCurrency));
      }
      setPercentages(pctMap);
      setExactAmounts(exactMap);
    } else {
      setParticipantIds(activeIds);
      const pctMap = {};
      const exactMap = {};
      if (activeIds.length > 0) {
        const base = Math.floor(10000 / activeIds.length) / 100;
        let rem = 100;
        activeIds.forEach((id, idx) => {
          const val = idx === activeIds.length - 1 ? Number(rem.toFixed(2)) : base;
          pctMap[id] = String(val);
          exactMap[id] = '';
          rem -= val;
        });
      }
      setPercentages(pctMap);
      setExactAmounts(exactMap);
    }
  }, [open, initialExpense, defaultRoomId, defaultMode, defaultCurrency, currentUserId, isEditing, rooms]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const availablePersonalCategories = Array.from(
    new Set([
      ...SUGGESTED_PERSONAL_CATEGORIES,
      ...personalExpenses
        .filter((i) => (i.type || 'expense') === 'expense')
        .map((i) => i.category)
        .filter(Boolean),
    ]),
  );

  const selectedRoom = rooms.find((r) => r._id === roomId) || initialRoom;
  const activeMembers = (selectedRoom?.members || []).filter((m) => m.isActive);
  const currency = destination === 'personal' ? personalCurrency : (selectedRoom?.currency || 'INR');
  const step = currency === 'JPY' ? '1' : '0.01';
  const numericAmount = Number(amount);
  const perPerson =
    Number.isFinite(numericAmount) && numericAmount > 0 && participantIds.length > 0
      ? numericAmount / participantIds.length
      : 0;

  const percentageSum = participantIds.reduce(
    (acc, id) => acc + (Number(percentages[id]) || 0),
    0,
  );
  const exactSum = participantIds.reduce(
    (acc, id) => acc + (Number(exactAmounts[id]) || 0),
    0,
  );
  const exactRemaining = Number.isFinite(numericAmount) ? numericAmount - exactSum : 0;

  const handleRoomChange = (nextRoomId) => {
    setRoomId(nextRoomId);
    const nextRoom = rooms.find((r) => r._id === nextRoomId);
    if (nextRoom) {
      const nextActive = nextRoom.members.filter((m) => m.isActive).map((m) => String(m._id));
      setPaidBy(getDefaultPayerId(nextRoom, currentUserId));
      setParticipantIds(nextActive);
      const pctMap = {};
      const exactMap = {};
      if (nextActive.length > 0) {
        const base = Math.floor(10000 / nextActive.length) / 100;
        let rem = 100;
        nextActive.forEach((id, idx) => {
          const val = idx === nextActive.length - 1 ? Number(rem.toFixed(2)) : base;
          pctMap[id] = String(val);
          exactMap[id] = '';
          rem -= val;
        });
      }
      setPercentages(pctMap);
      setExactAmounts(exactMap);
    }
  };

  const toggleMember = (memberId) => {
    setParticipantIds((prev) => {
      if (prev.includes(memberId)) {
        if (prev.length === 1) return prev;
        return prev.filter((id) => id !== memberId);
      }
      return [...prev, memberId];
    });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');

    if (!title.trim() || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Enter a valid expense title and amount greater than 0.');
      return;
    }

    if (destination === 'personal') {
      const finalCategory =
        categoryChoice === '__custom__' ? customCategory.trim() : categoryChoice;
      if (!finalCategory) {
        setError('Please enter a custom category name.');
        return;
      }

      setSubmitting(true);
      try {
        const personalPayload = {
          type: 'expense',
          title: title.trim(),
          amount: numericAmount,
          currency: personalCurrency,
          category: finalCategory,
          date,
          note: note.trim(),
        };
        if (repeatEnabled && onSaveRecurringPersonal) {
          await onSaveRecurringPersonal({
            ...personalPayload,
            intervalValue: Math.max(1, parseInt(intervalValue, 10) || 1),
            intervalUnit,
            startDate: date,
            endDate: endDate || null,
          });
        } else {
          await onSavePersonal(personalPayload);
        }
        onClose();
      } catch (err) {
        setError(err.message || 'Failed to save personal expense.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!selectedRoom) {
      setError('Create a room first, or switch to Personal expense.');
      return;
    }

    if (splitType === 'percentage' && Math.abs(percentageSum - 100) > 1e-4) {
      setError(`Percentages must sum to 100 (currently ${percentageSum.toFixed(2)}%).`);
      return;
    }

    if (splitType === 'exact' && Math.abs(exactRemaining) > 0.005) {
      setError(
        `Custom amounts must add up to ${formatMoney(numericAmount, currency)} (${formatMoney(Math.abs(exactRemaining), currency)} ${exactRemaining > 0 ? 'remaining' : 'over'}).`,
      );
      return;
    }

    const payload = {
      title: title.trim(),
      amount: numericAmount,
      date,
      paidBy,
      splitType,
    };

    if (splitType === 'equal') {
      payload.participantIds = participantIds;
    } else if (splitType === 'percentage') {
      payload.splits = participantIds.map((memberId) => ({
        memberId,
        percentage: Number(percentages[memberId]) || 0,
      }));
    } else {
      payload.splits = participantIds.map((memberId) => ({
        memberId,
        amount: Number(exactAmounts[memberId]) || 0,
      }));
    }

    if (isEditing && summary.trim()) {
      payload.summary = summary.trim();
    }

    setSubmitting(true);
    try {
      if (!isEditing && repeatEnabled && onSaveRecurringRoom) {
        await onSaveRecurringRoom(selectedRoom._id, {
          ...payload,
          intervalValue: Math.max(1, parseInt(intervalValue, 10) || 1),
          intervalUnit,
          startDate: date,
          endDate: endDate || null,
        });
      } else {
        await onSave(selectedRoom._id, payload, initialExpense?._id);
      }
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to save expense.');
    } finally {
      setSubmitting(false);
    }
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
            <span className="eyebrow">
              {isEditing
                ? 'EDIT EXPENSE'
                : destination === 'personal'
                  ? 'PERSONAL EXPENSE'
                  : 'NEW EXPENSE'}
            </span>
            <h2 id="expense-title">
              {isEditing
                ? 'Edit expense'
                : destination === 'personal'
                  ? 'Add personal expense'
                  : 'Add an expense'}
            </h2>
          </div>
          <button className="icon-button" type="button" aria-label="Close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {!isEditing && (
          <div
            className="auth-tabs"
            role="tablist"
            aria-label="Expense destination"
            style={{ marginBottom: 14 }}
          >
            <button
              type="button"
              role="tab"
              aria-selected={destination === 'room'}
              className={destination === 'room' ? 'active' : ''}
              onClick={() => {
                setDestination('room');
                setError('');
              }}
            >
              <Users size={14} style={{ marginRight: 6, verticalAlign: '-2px' }} />
              Shared room
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={destination === 'personal'}
              className={destination === 'personal' ? 'active' : ''}
              onClick={() => {
                setDestination('personal');
                setError('');
              }}
            >
              <Wallet size={14} style={{ marginRight: 6, verticalAlign: '-2px' }} />
              Personal
            </button>
          </div>
        )}

        {error && (
          <div className="auth-error" role="alert" style={{ marginBottom: 14 }}>
            {error}
          </div>
        )}

        {destination === 'room' && rooms.length === 0 ? (
          <div>
            <p className="muted-note" style={{ textAlign: 'left', marginBottom: 20 }}>
              No rooms yet. Create your first room to split expenses, or switch to the <strong>Personal</strong> tab above.
            </p>
            {!isEditing && (
              <div className="repeat-box">
                <label className="repeat-toggle">
                  <input
                    type="checkbox"
                    checked={repeatEnabled}
                    onChange={(e) => setRepeatEnabled(e.target.checked)}
                  />
                  <span>Repeat expense automatically</span>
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
              <button className="secondary-button" type="button" onClick={onClose}>
                Cancel
              </button>
              <button
                className="primary-button"
                type="button"
                onClick={() => {
                  onClose();
                  onOpenCreateRoom?.();
                }}
              >
                Create room
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <div className="form-grid">
              <label>
                Expense title
                <input
                  required
                  autoFocus
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    destination === 'personal'
                      ? 'e.g. Coffee, Metro pass'
                      : 'e.g. Beach Villa Deposit'
                  }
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

            {destination === 'personal' ? (
              <>
                <div className="form-grid">
                  <label>
                    Amount ({personalCurrency})
                    <input
                      required
                      type="number"
                      min={personalCurrency === 'JPY' ? '1' : '0.01'}
                      step={step}
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder="0.00"
                    />
                  </label>
                  <label>
                    Currency
                    <select
                      value={personalCurrency}
                      onChange={(e) => setPersonalCurrency(e.target.value)}
                    >
                      {Object.values(CURRENCIES).map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.code}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label>
                  Category
                  <select
                    value={categoryChoice}
                    onChange={(e) => setCategoryChoice(e.target.value)}
                  >
                    {availablePersonalCategories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                    <option value="__custom__">+ Custom category...</option>
                  </select>
                </label>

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
              </>
            ) : (
              <>
                <div className="form-grid">
                  <label>
                    Amount ({currency})
                    <input
                      required
                      type="number"
                      min={currency === 'JPY' ? '1' : '0.01'}
                      step={step}
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      placeholder="0.00"
                    />
                  </label>
                  <label>
                    Room
                    <select
                      value={roomId}
                      disabled={isEditing}
                      onChange={(e) => handleRoomChange(e.target.value)}
                    >
                      {rooms.map((r) => (
                        <option key={r._id} value={r._id}>
                          {r.name} ({r.currency})
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="form-grid">
                  <label>
                    Paid by
                    <select value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
                      {activeMembers.map((member) => (
                        <option key={member._id} value={member._id}>
                          {member.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Split type
                    <select value={splitType} onChange={(e) => setSplitType(e.target.value)}>
                      <option value="equal">Equal (largest remainder)</option>
                      <option value="percentage">Percentage (%)</option>
                      <option value="exact">Custom exact amounts</option>
                    </select>
                  </label>
                </div>

                <div className="split-field">
                  <div className="split-header">
                    <span>
                      {splitType === 'equal'
                        ? `Split equally among (${participantIds.length})`
                        : splitType === 'percentage'
                          ? `Percentage split (total: ${percentageSum.toFixed(2)}%)`
                          : 'Custom exact split'}
                    </span>
                    {splitType === 'equal' && perPerson > 0 && (
                      <strong>{formatMoney(perPerson, currency)} / person</strong>
                    )}
                    {splitType === 'exact' && Number.isFinite(numericAmount) && numericAmount > 0 && (
                      <strong className={Math.abs(exactRemaining) <= 0.005 ? 'positive' : 'negative'}>
                        {Math.abs(exactRemaining) <= 0.005
                          ? 'Balanced'
                          : `${formatMoney(Math.abs(exactRemaining), currency)} ${exactRemaining > 0 ? 'left' : 'over'}`}
                      </strong>
                    )}
                  </div>

                  <div className="chip-group">
                    {activeMembers.map((member) => {
                      const id = String(member._id);
                      const active = participantIds.includes(id);
                      return (
                        <button
                          key={id}
                          type="button"
                          className={`chip-toggle ${active ? 'active' : ''}`}
                          onClick={() => toggleMember(id)}
                          aria-pressed={active}
                        >
                          {member.name}
                        </button>
                      );
                    })}
                  </div>

                  {splitType === 'percentage' && (
                    <div className="pct-grid">
                      {activeMembers
                        .filter((m) => participantIds.includes(String(m._id)))
                        .map((member) => {
                          const id = String(member._id);
                          return (
                            <label className="pct-row" key={id}>
                              <span>{member.name} (%)</span>
                              <input
                                type="number"
                                min="0"
                                max="100"
                                step="0.01"
                                value={percentages[id] ?? ''}
                                onChange={(e) =>
                                  setPercentages((prev) => ({ ...prev, [id]: e.target.value }))
                                }
                              />
                            </label>
                          );
                        })}
                    </div>
                  )}

                  {splitType === 'exact' && (
                    <div className="pct-grid">
                      {activeMembers
                        .filter((m) => participantIds.includes(String(m._id)))
                        .map((member) => {
                          const id = String(member._id);
                          return (
                            <label className="pct-row" key={id}>
                              <span>{member.name} ({currency})</span>
                              <input
                                type="number"
                                min="0"
                                step={step}
                                value={exactAmounts[id] ?? ''}
                                onChange={(e) =>
                                  setExactAmounts((prev) => ({ ...prev, [id]: e.target.value }))
                                }
                                placeholder="0.00"
                              />
                            </label>
                          );
                        })}
                    </div>
                  )}
                </div>

                {isEditing && (
                  <label>
                    Edit note (optional)
                    <input
                      value={summary}
                      onChange={(e) => setSummary(e.target.value)}
                      placeholder="e.g. Adjusted shares after room upgrade"
                    />
                  </label>
                )}
              </>
            )}

            {!isEditing && (
              <div className="repeat-box">
                <label className="repeat-toggle">
                  <input
                    type="checkbox"
                    checked={repeatEnabled}
                    onChange={(e) => setRepeatEnabled(e.target.checked)}
                  />
                  <span>Repeat expense automatically</span>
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
              <button className="secondary-button" type="button" onClick={onClose} disabled={submitting}>
                Cancel
              </button>
              <button className="primary-button" type="submit" disabled={submitting}>
                {submitting
                  ? 'Saving...'
                  : isEditing
                    ? 'Save changes'
                    : destination === 'personal'
                      ? 'Save personal expense'
                      : 'Save expense'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
