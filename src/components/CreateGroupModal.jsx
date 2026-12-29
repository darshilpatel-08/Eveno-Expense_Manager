import React, { useEffect, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { CURRENCIES } from '../store/constants.js';

export default function CreateGroupModal({
  open,
  onClose,
  defaultCurrency = 'INR',
  defaultMemberName = '',
  defaultMemberUpi = '',
  onCreate,
}) {
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState(defaultCurrency);
  const [members, setMembers] = useState([
    { name: defaultMemberName, upiId: defaultMemberUpi },
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setName('');
    setCurrency(defaultCurrency || 'INR');
    setMembers([
      { name: defaultMemberName || '', upiId: defaultMemberUpi || '' },
    ]);
    setError('');
    setSubmitting(false);
  }, [open, defaultCurrency, defaultMemberName, defaultMemberUpi]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const updateMember = (index, field, value) => {
    setMembers((prev) =>
      prev.map((m, idx) => (idx === index ? { ...m, [field]: value } : m)),
    );
  };

  const addRow = () => {
    setMembers((prev) => [...prev, { name: '', upiId: '' }]);
  };

  const removeRow = (index) => {
    if (members.length <= 1) return;
    setMembers((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    const cleaned = members
      .map((m) => ({ name: m.name.trim(), upiId: m.upiId.trim() }))
      .filter((m) => m.name);

    if (!name.trim()) {
      setError('Room name is required.');
      return;
    }
    if (cleaned.length < 1) {
      setError('Please enter at least 1 member name to create a room.');
      return;
    }

    setSubmitting(true);
    try {
      await onCreate({ name: name.trim(), currency, members: cleaned });
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to create room.');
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
        aria-labelledby="group-modal-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <span className="eyebrow">NEW ROOM</span>
            <h2 id="group-modal-title">Create an expense room</h2>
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

        <form onSubmit={handleSubmit}>
          <div className="form-grid">
            <label>
              Room name
              <input
                required
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Goa Trip"
              />
            </label>
            <label>
              Currency
              <select value={currency} onChange={(e) => setCurrency(e.target.value)}>
                {Object.values(CURRENCIES).map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="split-field">
            <div className="split-header">
              <span>Members (add more later or share invite link)</span>
              <button className="text-button" type="button" onClick={addRow}>
                <Plus size={14} /> Add member
              </button>
            </div>
            <div className="member-rows-list">
              {members.map((member, index) => (
                <div className="member-input-row" key={index}>
                  <input
                    required={index === 0}
                    value={member.name}
                    onChange={(e) => updateMember(index, 'name', e.target.value)}
                    placeholder={index === 0 ? 'Your name' : `Member ${index + 1} name`}
                  />
                  <input
                    value={member.upiId}
                    onChange={(e) => updateMember(index, 'upiId', e.target.value)}
                    placeholder="UPI ID (optional)"
                    className="mono-input"
                  />
                  {members.length > 1 && (
                    <button
                      type="button"
                      className="icon-action danger"
                      aria-label="Remove member row"
                      onClick={() => removeRow(index)}
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="modal-actions">
            <button className="secondary-button" type="button" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            <button className="primary-button" type="submit" disabled={submitting}>
              {submitting ? 'Creating...' : 'Create room'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
