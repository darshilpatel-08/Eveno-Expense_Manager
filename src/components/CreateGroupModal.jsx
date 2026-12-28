import React, { useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { GROUP_COLORS, GROUP_ICONS } from '../store/constants.js';

export default function CreateGroupModal({ open, onClose, onCreate }) {
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('plane');
  const [color, setColor] = useState('coral');
  const [memberInput, setMemberInput] = useState('');
  const [members, setMembers] = useState([]);

  useEffect(() => {
    if (!open) return;
    setName('');
    setIcon('plane');
    setColor('coral');
    setMemberInput('');
    setMembers([]);
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const addMember = () => {
    const clean = memberInput.trim();
    if (!clean) return;
    if (clean.toLowerCase() === 'you' || members.some((m) => m.toLowerCase() === clean.toLowerCase())) {
      setMemberInput('');
      return;
    }
    setMembers((prev) => [...prev, clean]);
    setMemberInput('');
  };

  const handleMemberKeyDown = (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      addMember();
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!name.trim()) return;
    const pendingMember = memberInput.trim();
    const finalMembers =
      pendingMember &&
      pendingMember.toLowerCase() !== 'you' &&
      !members.some((m) => m.toLowerCase() === pendingMember.toLowerCase())
        ? [...members, pendingMember]
        : members;
    onCreate({ name, icon, color, members: finalMembers });
    onClose();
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
            <span className="eyebrow">NEW GROUP</span>
            <h2 id="group-modal-title">Create an expense group</h2>
          </div>
          <button className="icon-button" type="button" aria-label="Close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <label>
            Group name
            <input
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Goa Road Trip"
            />
          </label>

          <div className="form-grid">
            <div className="picker-field">
              <span>Icon</span>
              <div className="icon-picker">
                {Object.entries(GROUP_ICONS).map(([key, Icon]) => (
                  <button
                    key={key}
                    type="button"
                    className={`icon-choice ${icon === key ? 'active' : ''}`}
                    aria-label={key}
                    onClick={() => setIcon(key)}
                  >
                    <Icon size={18} />
                  </button>
                ))}
              </div>
            </div>

            <label>
              Color accent
              <select value={color} onChange={(e) => setColor(e.target.value)}>
                {GROUP_COLORS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="split-field">
            <span>Members (you are added automatically)</span>
            <div className="inline-add-row">
              <input
                value={memberInput}
                onChange={(e) => setMemberInput(e.target.value)}
                onKeyDown={handleMemberKeyDown}
                placeholder="Add member name..."
              />
              <button className="secondary-button" type="button" onClick={addMember}>
                <Plus size={15} /> Add
              </button>
            </div>
            <div className="chip-group">
              <span className="chip-static">You</span>
              {members.map((member) => (
                <button
                  key={member}
                  type="button"
                  className="chip-toggle active"
                  onClick={() => setMembers((prev) => prev.filter((m) => m !== member))}
                  title="Click to remove"
                >
                  {member} <X size={12} />
                </button>
              ))}
            </div>
          </div>

          <div className="modal-actions">
            <button className="secondary-button" type="button" onClick={onClose}>
              Cancel
            </button>
            <button className="primary-button" type="submit">
              Create group
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
