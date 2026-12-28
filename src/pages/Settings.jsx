import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Copy,
  CreditCard,
  Lock,
  LogOut,
  Moon,
  Palette,
  RotateCcw,
  Sun,
  User,
} from 'lucide-react';
import { CURRENCIES, getInitials } from '../store/constants.js';

const TABS = [
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'payments', label: 'Payments', icon: CreditCard },
  { id: 'security', label: 'Security', icon: Lock },
  { id: 'appearance', label: 'Appearance', icon: Palette },
];

export default function SettingsPage({
  settings,
  onUpdateSettings,
  onClearAllData,
  onLogout,
  onShowToast,
}) {
  const [tab, setTab] = useState('profile');
  const [name, setName] = useState(settings.name);
  const [email, setEmail] = useState(settings.email);
  const [currency, setCurrency] = useState(settings.currency);
  const [upiId, setUpiId] = useState(settings.upiId || '');
  const fileRef = useRef(null);

  useEffect(() => {
    setName(settings.name);
    setEmail(settings.email);
    setCurrency(settings.currency);
    setUpiId(settings.upiId || '');
  }, [settings]);

  const handlePhotoChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onShowToast('Please choose an image file', 'info');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      onUpdateSettings({ photoUrl: String(reader.result || '') }, 'Profile photo updated');
    };
    reader.readAsDataURL(file);
  };

  const handleProfileSubmit = (event) => {
    event.preventDefault();
    if (!name.trim() || !email.trim()) return;
    onUpdateSettings({ name: name.trim(), email: email.trim(), currency }, 'Profile saved');
  };

  const handlePaymentsSubmit = (event) => {
    event.preventDefault();
    onUpdateSettings({ upiId: upiId.trim() }, 'Payment settings saved');
  };

  const handleCopyUpi = () => {
    if (!upiId.trim()) return;
    navigator.clipboard?.writeText(upiId.trim()).then(
      () => onShowToast('UPI ID copied'),
      () => onShowToast('Unable to copy UPI ID', 'info'),
    );
  };

  return (
    <section className="settings-layout">
      <aside className="settings-nav" aria-label="Settings sections">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            className={tab === id ? 'active' : ''}
            onClick={() => setTab(id)}
          >
            <Icon size={18} />
            {label}
          </button>
        ))}
      </aside>

      <article className="panel settings-card">
        {tab === 'profile' && (
          <>
            <div className="panel-header">
              <div>
                <h2>Profile details</h2>
                <p>Update your personal information and default currency</p>
              </div>
            </div>
            <div className="profile-details">
              <div className="avatar large">
                {settings.photoUrl ? (
                  <img src={settings.photoUrl} alt={settings.name} />
                ) : (
                  getInitials(settings.name)
                )}
              </div>
              <div className="photo-actions">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={handlePhotoChange}
                />
                <button
                  className="secondary-button"
                  type="button"
                  onClick={() => fileRef.current?.click()}
                >
                  Change photo
                </button>
                {settings.photoUrl && (
                  <button
                    className="text-button"
                    type="button"
                    onClick={() => onUpdateSettings({ photoUrl: '' }, 'Photo removed')}
                  >
                    Remove photo
                  </button>
                )}
              </div>
            </div>
            <form className="settings-form" onSubmit={handleProfileSubmit}>
              <label>
                Full name
                <input required value={name} onChange={(e) => setName(e.target.value)} />
              </label>
              <label>
                Email address
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              <label>
                Default currency
                <select value={currency} onChange={(e) => setCurrency(e.target.value)}>
                  {Object.values(CURRENCIES).map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
              <button className="primary-button" type="submit">
                Save changes
              </button>
            </form>
          </>
        )}

        {tab === 'notifications' && (
          <>
            <div className="panel-header">
              <div>
                <h2>Notifications</h2>
                <p>Choose which expense updates you want to receive</p>
              </div>
            </div>
            <div className="settings-list">
              {[
                {
                  key: 'expenseAdded',
                  title: 'Expense added',
                  desc: 'Notify when someone logs a shared expense in your groups',
                },
                {
                  key: 'settlementReceived',
                  title: 'Settlement received',
                  desc: 'Notify when a balance or expense is marked settled',
                },
                {
                  key: 'reminders',
                  title: 'Payment reminders',
                  desc: 'Gentle reminders for unsettled balances older than 7 days',
                },
                {
                  key: 'weeklyDigest',
                  title: 'Weekly digest',
                  desc: 'Summary of your weekly spend and active group balances',
                },
              ].map((item) => {
                const checked = Boolean(settings.notifications[item.key]);
                return (
                  <label className="toggle-row" key={item.key}>
                    <span>
                      <strong>{item.title}</strong>
                      <small>{item.desc}</small>
                    </span>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        onUpdateSettings(
                          { notifications: { [item.key]: e.target.checked } },
                          'Notification preference updated',
                        )
                      }
                    />
                  </label>
                );
              })}
            </div>
          </>
        )}

        {tab === 'payments' && (
          <>
            <div className="panel-header">
              <div>
                <h2>Payments</h2>
                <p>Manage your UPI handle shown during settlements</p>
              </div>
            </div>
            <form className="settings-form settings-form-padded" onSubmit={handlePaymentsSubmit}>
              <label>
                UPI ID
                <div className="inline-add-row">
                  <input
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="yourname@okaxis"
                    className="mono-input"
                  />
                  <button
                    className="secondary-button"
                    type="button"
                    onClick={handleCopyUpi}
                  >
                    <Copy size={15} /> Copy
                  </button>
                </div>
              </label>
              <label>
                Settlement currency
                <select
                  value={settings.currency}
                  onChange={(e) =>
                    onUpdateSettings({ currency: e.target.value }, 'Default currency updated')
                  }
                >
                  {Object.values(CURRENCIES).map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
              <button className="primary-button" type="submit">
                Save payment details
              </button>
            </form>
          </>
        )}

        {tab === 'security' && (
          <>
            <div className="panel-header">
              <div>
                <h2>Security & data</h2>
                <p>Protect your account and manage local workspace data</p>
              </div>
            </div>
            <div className="settings-list">
              <label className="toggle-row">
                <span>
                  <strong>Two-factor authentication</strong>
                  <small>Require a verification code on new sign-ins</small>
                </span>
                <input
                  type="checkbox"
                  checked={Boolean(settings.security.twoFactor)}
                  onChange={(e) =>
                    onUpdateSettings(
                      { security: { twoFactor: e.target.checked } },
                      e.target.checked ? '2FA enabled' : '2FA disabled',
                    )
                  }
                />
              </label>
              <div className="toggle-row static">
                <span>
                  <strong>Auto-lock session</strong>
                  <small>
                    {settings.security.lastPasswordChange
                      ? `Last password update: ${settings.security.lastPasswordChange}`
                      : 'Choose how long to keep your session unlocked'}
                  </small>
                </span>
                <select
                  value={settings.security.sessionTimeout}
                  onChange={(e) =>
                    onUpdateSettings(
                      { security: { sessionTimeout: e.target.value } },
                      'Session timeout updated',
                    )
                  }
                >
                  <option value="15m">15 minutes</option>
                  <option value="30m">30 minutes</option>
                  <option value="1h">1 hour</option>
                  <option value="never">Never</option>
                </select>
              </div>
              <div className="toggle-row static">
                <span>
                  <strong>Clear all data</strong>
                  <small>Remove all groups, expenses, and activity stored in this browser</small>
                </span>
                <button
                  className="secondary-button danger-outline"
                  type="button"
                  onClick={onClearAllData}
                >
                  <RotateCcw size={15} /> Clear data
                </button>
              </div>
              <div className="toggle-row static">
                <span>
                  <strong>Sign out</strong>
                  <small>End your current session and switch accounts</small>
                </span>
                <button
                  className="secondary-button"
                  type="button"
                  onClick={onLogout}
                >
                  <LogOut size={15} /> Sign out
                </button>
              </div>
            </div>
          </>
        )}

        {tab === 'appearance' && (
          <>
            <div className="panel-header">
              <div>
                <h2>Appearance</h2>
                <p>Switch between the Stitch Indigo Light and Deep Navy Dark themes</p>
              </div>
            </div>
            <div className="theme-grid">
              <button
                type="button"
                className={`theme-card ${settings.theme === 'light' ? 'active' : ''}`}
                onClick={() => onUpdateSettings({ theme: 'light' }, 'Switched to Light theme')}
              >
                <div className="theme-preview light">
                  <span className="bar" />
                  <span className="card-swatch" />
                </div>
                <div className="theme-meta">
                  <Sun size={16} />
                  <strong>Light</strong>
                  <span>Slate & Indigo</span>
                </div>
              </button>

              <button
                type="button"
                className={`theme-card ${settings.theme === 'dark' ? 'active' : ''}`}
                onClick={() => onUpdateSettings({ theme: 'dark' }, 'Switched to Dark theme')}
              >
                <div className="theme-preview dark">
                  <span className="bar" />
                  <span className="card-swatch" />
                </div>
                <div className="theme-meta">
                  <Moon size={16} />
                  <strong>Dark</strong>
                  <span>Deep Navy & Indigo</span>
                </div>
              </button>
            </div>
          </>
        )}
      </article>
    </section>
  );
}
