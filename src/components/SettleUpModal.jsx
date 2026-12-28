import React, { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { formatMoney } from '../store/constants.js';

const METHODS = ['UPI', 'Bank transfer', 'Cash', 'Card'];

export default function SettleUpModal({
  open,
  onClose,
  groups,
  expenses,
  groupStats,
  currency,
  upiId,
  defaultGroupId,
  onSettleGroup,
  onSettleAll,
}) {
  const [target, setTarget] = useState('all');
  const [method, setMethod] = useState('UPI');

  useEffect(() => {
    if (!open) return;
    setTarget(defaultGroupId || 'all');
  }, [open, defaultGroupId]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const targetExpenses =
    target === 'all'
      ? expenses.filter((e) => e.status !== 'settled')
      : expenses.filter((e) => e.groupId === target && e.status !== 'settled');

  const selectedGroup = target !== 'all' ? groups.find((g) => g.id === target) : null;
  const totalNet =
    target === 'all'
      ? Object.values(groupStats).reduce((acc, g) => acc + g.netBalance, 0)
      : groupStats[target]?.netBalance || 0;

  const handleConfirm = (event) => {
    event.preventDefault();
    if (target === 'all') {
      onSettleAll(method);
    } else {
      onSettleGroup(target, method);
    }
    onClose();
  };

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <div
        className="expense-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settle-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <span className="eyebrow">SETTLE UP</span>
            <h2 id="settle-title">Settle balances</h2>
          </div>
          <button className="icon-button" type="button" aria-label="Close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleConfirm}>
          <label>
            Which balances to settle
            <select value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="all">All groups ({expenses.filter((e) => e.status !== 'settled').length} open)</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name} ({groupStats[g.id]?.openCount || 0} open)
                </option>
              ))}
            </select>
          </label>

          <div className="settle-summary">
            <div>
              <span>{selectedGroup ? `${selectedGroup.name} net` : 'Overall net balance'}</span>
              <strong className={totalNet < 0 ? 'negative' : totalNet > 0 ? 'positive' : ''}>
                {totalNet > 0 ? '+' : ''}
                {formatMoney(totalNet, currency)}
              </strong>
            </div>
            <p>
              {targetExpenses.length === 0
                ? 'Everything in this selection is already settled.'
                : `${targetExpenses.length} unsettled expense${targetExpenses.length === 1 ? '' : 's'} will be marked as settled.`}
            </p>
          </div>

          <label>
            Payment method
            <select value={method} onChange={(e) => setMethod(e.target.value)}>
              {METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>

          {method === 'UPI' && upiId && (
            <div className="upi-box">
              <span>Your UPI ID</span>
              <code>{upiId}</code>
            </div>
          )}

          <div className="modal-actions">
            <button className="secondary-button" type="button" onClick={onClose}>
              Cancel
            </button>
            <button
              className="primary-button"
              type="submit"
              disabled={targetExpenses.length === 0}
            >
              <Check size={16} />
              Confirm settlement
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
