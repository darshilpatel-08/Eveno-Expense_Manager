import React, { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';

export default function SettleUpModal({
  open,
  onClose,
  rooms,
  defaultRoomId,
  prefillTransfer,
  onRecordSettlement,
}) {
  const [roomId, setRoomId] = useState('');
  const [fromMemberId, setFromMemberId] = useState('');
  const [toMemberId, setToMemberId] = useState('');
  const [amount, setAmount] = useState('');
  const [status, setStatus] = useState('completed');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    const room = rooms.find((r) => r._id === defaultRoomId) || rooms[0];
    if (!room) return;
    setRoomId(room._id);
    setFromMemberId(
      prefillTransfer?.fromMemberId || String(room.members[0]?._id || ''),
    );
    setToMemberId(
      prefillTransfer?.toMemberId || String(room.members[1]?._id || ''),
    );
    setAmount(prefillTransfer?.amount ? String(prefillTransfer.amount) : '');
    setStatus('completed');
    setNote('');
    setError('');
    setSubmitting(false);
  }, [open, rooms, defaultRoomId, prefillTransfer]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  if (rooms.length === 0) {
    return (
      <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
        <div
          className="expense-modal"
          role="dialog"
          aria-modal="true"
          onMouseDown={(event) => event.stopPropagation()}
        >
          <div className="modal-header">
            <div>
              <span className="eyebrow">SETTLE UP</span>
              <h2>No rooms available</h2>
            </div>
            <button className="icon-button" type="button" aria-label="Close" onClick={onClose}>
              <X size={18} />
            </button>
          </div>
          <p className="muted-note" style={{ textAlign: 'left', marginBottom: 20 }}>
            Create a room first before recording a settlement payment.
          </p>
          <div className="modal-actions">
            <button className="primary-button" type="button" onClick={onClose}>
              Got it
            </button>
          </div>
        </div>
      </div>
    );
  }

  const selectedRoom = rooms.find((r) => r._id === roomId) || rooms[0];
  const recipient = selectedRoom.members.find((m) => String(m._id) === String(toMemberId));

  const handleRoomChange = (nextRoomId) => {
    setRoomId(nextRoomId);
    const nextRoom = rooms.find((r) => r._id === nextRoomId);
    if (nextRoom) {
      setFromMemberId(String(nextRoom.members[0]?._id || ''));
      setToMemberId(String(nextRoom.members[1]?._id || ''));
    }
  };

  const handleConfirm = async (event) => {
    event.preventDefault();
    setError('');

    const num = Number(amount);
    if (!fromMemberId || !toMemberId) {
      setError('Select both payer and recipient.');
      return;
    }
    if (fromMemberId === toMemberId) {
      setError('Self-settlements are not allowed. Choose two different members.');
      return;
    }
    if (!Number.isFinite(num) || num <= 0) {
      setError('Amount must be greater than 0.');
      return;
    }

    setSubmitting(true);
    try {
      await onRecordSettlement(selectedRoom._id, {
        fromMemberId,
        toMemberId,
        amount: num,
        status,
        note: note.trim(),
      });
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to record settlement.');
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
        aria-labelledby="settle-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <span className="eyebrow">SETTLE UP</span>
            <h2 id="settle-title">Record a settlement</h2>
          </div>
          <button className="icon-button" type="button" aria-label="Close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {error && (
          <div className="auth-error" role="alert" style={{ marginBottom: 14 }}>
            {error}
          </div>
        )}

        <form onSubmit={handleConfirm}>
          <label>
            Room
            <select value={roomId} onChange={(e) => handleRoomChange(e.target.value)}>
              {rooms.map((r) => (
                <option key={r._id} value={r._id}>
                  {r.name} ({r.currency})
                </option>
              ))}
            </select>
          </label>

          <div className="form-grid">
            <label>
              From (payer)
              <select value={fromMemberId} onChange={(e) => setFromMemberId(e.target.value)}>
                {selectedRoom.members.map((m) => (
                  <option key={m._id} value={m._id}>
                    {m.name}{m.isActive ? '' : ' (Inactive)'}
                  </option>
                ))}
              </select>
            </label>
            <label>
              To (recipient)
              <select value={toMemberId} onChange={(e) => setToMemberId(e.target.value)}>
                {selectedRoom.members.map((m) => (
                  <option key={m._id} value={m._id}>
                    {m.name}{m.isActive ? '' : ' (Inactive)'}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="form-grid">
            <label>
              Amount ({selectedRoom.currency})
              <input
                required
                type="number"
                min={selectedRoom.currency === 'JPY' ? '1' : '0.01'}
                step={selectedRoom.currency === 'JPY' ? '1' : '0.01'}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
              />
            </label>
            <label>
              Status
              <select value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="completed">Completed</option>
                <option value="pending">Pending</option>
              </select>
            </label>
          </div>

          {recipient?.upiId && (
            <div className="upi-box">
              <span>{recipient.name}&apos;s UPI ID</span>
              <code>{recipient.upiId}</code>
            </div>
          )}

          <label>
            Note (optional)
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Paid via GPay UPI"
            />
          </label>

          <div className="modal-actions">
            <button className="secondary-button" type="button" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            <button className="primary-button" type="submit" disabled={submitting}>
              <Check size={16} />
              {submitting ? 'Saving...' : 'Save settlement'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
