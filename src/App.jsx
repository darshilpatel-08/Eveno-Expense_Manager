import React, { useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  ChevronDown,
  Info,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Plus,
  ReceiptText,
  Search,
  Settings,
  Sun,
  Users,
  X,
} from 'lucide-react';
import Overview from './pages/Overview.jsx';
import Groups from './pages/Groups.jsx';
import Expenses from './pages/Expenses.jsx';
import ActivityPage from './pages/Activity.jsx';
import SettingsPage from './pages/Settings.jsx';
import ExpenseModal from './components/ExpenseModal.jsx';
import CreateGroupModal from './components/CreateGroupModal.jsx';
import SettleUpModal from './components/SettleUpModal.jsx';
import AuthPage from './pages/Auth.jsx';
import { getGreeting, getInitials } from './store/constants.js';
import { useAuth } from './store/useAuth.js';
import { useEvenoStore } from './store/useEvenoStore.js';

const navItems = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'groups', label: 'Groups', icon: Users },
  { id: 'expenses', label: 'Expenses', icon: ReceiptText },
  { id: 'activity', label: 'Activity', icon: Activity },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const auth = useAuth();
  const store = useEvenoStore();
  const [page, setPage] = useState(() => {
    const hash = window.location.hash.slice(1);
    return navItems.some((item) => item.id === hash) ? hash : 'overview';
  });
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGroupId, setSelectedGroupId] = useState(null);

  const [expenseModalState, setExpenseModalState] = useState({
    open: false,
    expense: null,
    defaultGroupId: null,
  });
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [settleModalState, setSettleModalState] = useState({
    open: false,
    defaultGroupId: null,
  });

  useEffect(() => {
    window.location.hash = page;
    const handleHashChange = () => {
      const hash = window.location.hash.slice(1);
      if (navItems.some((item) => item.id === hash)) {
        setPage(hash);
      } else {
        setPage('overview');
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [page]);

  const navigate = (nextPage) => {
    setPage(nextPage);
    if (nextPage !== 'groups') {
      setSelectedGroupId(null);
    }
    setMenuOpen(false);
  };

  const openGroupDetail = (groupId) => {
    setSelectedGroupId(groupId);
    setPage('groups');
    setMenuOpen(false);
  };

  const openAddExpense = (defaultGroupId = null) => {
    setExpenseModalState({ open: true, expense: null, defaultGroupId });
  };

  const openEditExpense = (expense) => {
    setExpenseModalState({ open: true, expense, defaultGroupId: expense.groupId });
  };

  const handleSaveExpense = (payload, expenseId) => {
    if (expenseId) {
      store.updateExpense(expenseId, payload);
    } else {
      store.addExpense(payload);
    }
  };

  const openSettle = (defaultGroupId = null) => {
    setSettleModalState({ open: true, defaultGroupId });
  };

  const handleAuthSuccess = (signedInUser, message) => {
    const patch = {
      name: signedInUser.name,
      email: signedInUser.email,
    };
    if (signedInUser.picture) {
      patch.photoUrl = signedInUser.picture;
    }
    store.updateSettings(patch, message);
  };

  if (!auth.user) {
    return (
      <AuthPage
        theme={store.settings.theme}
        onToggleTheme={() =>
          store.updateSettings(
            { theme: store.settings.theme === 'dark' ? 'light' : 'dark' },
            null,
          )
        }
        onLogin={(creds) => {
          const res = auth.login(creds);
          if (res.ok) handleAuthSuccess(res.user, `Welcome back, ${res.user.name}`);
          return res;
        }}
        onSignup={(creds) => {
          const res = auth.signup(creds);
          if (res.ok) handleAuthSuccess(res.user, `Account created for ${res.user.name}`);
          return res;
        }}
        onGoogleSignIn={(info) => {
          const res = auth.signInWithGoogle(info);
          if (res.ok) handleAuthSuccess(res.user, `Signed in with Google as ${res.user.name}`);
          return res;
        }}
      />
    );
  }

  const firstName = store.settings.name.trim().split(/\s+/)[0] || 'there';
  const todayLabel = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
  const isDark = store.settings.theme === 'dark';

  const pages = {
    overview: (
      <Overview
        expenses={store.expenses}
        groups={store.groups}
        groupMap={store.groupMap}
        computed={store.computed}
        currency={store.settings.currency}
        searchQuery={searchQuery}
        onNavigate={navigate}
        onOpenGroup={openGroupDetail}
        onEditExpense={openEditExpense}
        onOpenSettle={openSettle}
      />
    ),
    groups: (
      <Groups
        groups={store.groups}
        expenses={store.expenses}
        groupStats={store.computed.groupStats}
        currency={store.settings.currency}
        searchQuery={searchQuery}
        selectedGroupId={selectedGroupId}
        onSelectGroup={setSelectedGroupId}
        onOpenCreateGroup={() => setCreateGroupOpen(true)}
        onAddExpenseForGroup={(groupId) => openAddExpense(groupId)}
        onEditExpense={openEditExpense}
        onToggleSettled={store.toggleExpenseSettled}
        onDeleteExpense={store.deleteExpense}
        onAddMember={store.addMemberToGroup}
        onRemoveMember={store.removeMemberFromGroup}
        onOpenSettle={openSettle}
      />
    ),
    expenses: (
      <Expenses
        expenses={store.expenses}
        groups={store.groups}
        groupMap={store.groupMap}
        currency={store.settings.currency}
        searchQuery={searchQuery}
        onToggleSettled={store.toggleExpenseSettled}
        onEditExpense={openEditExpense}
        onDeleteExpense={store.deleteExpense}
        onOpenAddExpense={() => openAddExpense(null)}
      />
    ),
    activity: <ActivityPage activity={store.activity} searchQuery={searchQuery} />,
    settings: (
      <SettingsPage
        settings={store.settings}
        onUpdateSettings={store.updateSettings}
        onClearAllData={store.clearAllData}
        onLogout={auth.logout}
        onShowToast={store.showToast}
      />
    ),
  };

  return (
    <div className="app-shell">
      <aside className={`sidebar ${menuOpen ? 'sidebar-open' : ''}`}>
        <div>
          <div className="brand">
            <div className="brand-mark">EV</div>
            <div>
              <strong>Eveno</strong>
              <span>Expense Manager</span>
            </div>
          </div>
          <nav className="nav-list" aria-label="Main navigation">
            {navItems.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                className={`nav-item ${page === id ? 'active' : ''}`}
                onClick={() => navigate(id)}
                type="button"
              >
                <Icon size={20} strokeWidth={1.8} />
                <span>{label}</span>
              </button>
            ))}
          </nav>
        </div>
        <div className="sidebar-footer">
          <button className="profile-card" type="button" onClick={() => navigate('settings')}>
            <div className="avatar">
              {store.settings.photoUrl ? (
                <img src={store.settings.photoUrl} alt={store.settings.name} />
              ) : (
                getInitials(store.settings.name)
              )}
            </div>
            <div className="profile-copy">
              <strong>{store.settings.name}</strong>
              <span>{store.settings.email}</span>
            </div>
            <ChevronDown size={16} />
          </button>
          <button
            className="logout-button"
            type="button"
            onClick={() => {
              auth.logout();
              store.showToast('Signed out', 'info');
            }}
          >
            <LogOut size={16} />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {menuOpen && (
        <button
          className="sidebar-backdrop"
          aria-label="Close menu"
          onClick={() => setMenuOpen(false)}
        />
      )}

      <div className="main-shell">
        <header className="topbar">
          <button
            className="icon-button mobile-menu"
            type="button"
            aria-label="Open menu"
            onClick={() => setMenuOpen(true)}
          >
            <Menu size={20} />
          </button>
          <div className="page-heading">
            <h1>
              {page === 'overview'
                ? `${getGreeting()}, ${firstName}`
                : navItems.find((item) => item.id === page)?.label}
            </h1>
            {page === 'overview' && <p>{todayLabel}</p>}
          </div>
          <div className="topbar-actions">
            <label className="search-box">
              <Search size={17} />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  page === 'expenses'
                    ? 'Search expenses...'
                    : page === 'groups'
                      ? 'Search groups or members...'
                      : 'Search expenses, groups...'
                }
              />
              {searchQuery && (
                <button
                  type="button"
                  className="search-clear"
                  aria-label="Clear search"
                  onClick={() => setSearchQuery('')}
                >
                  <X size={14} />
                </button>
              )}
            </label>
            <button
              className="icon-button"
              type="button"
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              onClick={() =>
                store.updateSettings(
                  { theme: isDark ? 'light' : 'dark' },
                  isDark ? 'Light theme enabled' : 'Dark theme enabled',
                )
              }
            >
              {isDark ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <button
              className="primary-button"
              type="button"
              onClick={() => openAddExpense(selectedGroupId)}
            >
              <Plus size={18} />
              <span>Add expense</span>
            </button>
          </div>
        </header>

        <main className="page-content">{pages[page]}</main>
      </div>

      <ExpenseModal
        open={expenseModalState.open}
        onClose={() => setExpenseModalState({ open: false, expense: null, defaultGroupId: null })}
        groups={store.groups}
        currency={store.settings.currency}
        initialExpense={expenseModalState.expense}
        defaultGroupId={expenseModalState.defaultGroupId}
        onSave={handleSaveExpense}
        onOpenCreateGroup={() => setCreateGroupOpen(true)}
      />

      <CreateGroupModal
        open={createGroupOpen}
        onClose={() => setCreateGroupOpen(false)}
        onCreate={(payload) => {
          const created = store.createGroup(payload);
          openGroupDetail(created.id);
        }}
      />

      <SettleUpModal
        open={settleModalState.open}
        onClose={() => setSettleModalState({ open: false, defaultGroupId: null })}
        groups={store.groups}
        expenses={store.expenses}
        groupStats={store.computed.groupStats}
        currency={store.settings.currency}
        upiId={store.settings.upiId}
        defaultGroupId={settleModalState.defaultGroupId}
        onSettleGroup={store.settleGroup}
        onSettleAll={store.settleAll}
      />

      {store.toast && (
        <div
          className={`toast ${store.toast.tone || 'success'}`}
          role="status"
          aria-live="polite"
        >
          {store.toast.tone === 'info' ? <Info size={16} /> : <CheckCircle2 size={16} />}
          <span>{store.toast.message}</span>
          <button
            type="button"
            className="toast-close"
            aria-label="Dismiss notification"
            onClick={store.dismissToast}
          >
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  );
}
