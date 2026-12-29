import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Info,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Plus,
  ReceiptText,
  RefreshCw,
  Search,
  Settings,
  Sun,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import Overview from './pages/Overview.jsx';
import Groups from './pages/Groups.jsx';
import Expenses from './pages/Expenses.jsx';
import PersonalPage from './pages/Personal.jsx';
import ActivityPage from './pages/Activity.jsx';
import SettingsPage from './pages/Settings.jsx';
import ExpenseModal from './components/ExpenseModal.jsx';
import CreateGroupModal from './components/CreateGroupModal.jsx';
import SettleUpModal from './components/SettleUpModal.jsx';
import LandingPage from './pages/Landing.jsx';
import { getGreeting, getInitials } from './store/constants.js';
import { useAuth } from './store/useAuth.js';
import { useEvenoStore } from './store/useEvenoStore.js';

const navItems = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'groups', label: 'Rooms', icon: Users },
  { id: 'expenses', label: 'Expenses', icon: ReceiptText },
  { id: 'personal', label: 'Personal', icon: Wallet },
  { id: 'activity', label: 'Activity', icon: Activity },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const auth = useAuth();
  const store = useEvenoStore(auth.user);
  const [page, setPage] = useState(() => {
    const hash = window.location.hash.slice(1);
    return navItems.some((item) => item.id === hash) ? hash : 'overview';
  });
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRoomId, setSelectedRoomId] = useState(null);
  const [pendingInviteCode, setPendingInviteCode] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get('invite');
    if (fromQuery) return fromQuery.trim();
    const hashMatch = window.location.hash.match(/^#join\/([^/]+)$/);
    return hashMatch ? decodeURIComponent(hashMatch[1]).trim() : '';
  });

  const [expenseModalState, setExpenseModalState] = useState({
    open: false,
    expense: null,
    defaultRoomId: null,
  });
  const [createRoomOpen, setCreateRoomOpen] = useState(false);
  const [settleModalState, setSettleModalState] = useState({
    open: false,
    defaultRoomId: null,
    prefillTransfer: null,
  });

  useEffect(() => {
    if (!pendingInviteCode || !auth.user) return;
    let cancelled = false;
    const code = pendingInviteCode;
    setPendingInviteCode('');

    const cleanUrl = `${window.location.pathname}#groups`;
    window.history.replaceState({}, '', cleanUrl);

    store
      .joinRoomByInviteCode(code)
      .then((room) => {
        if (!cancelled && room?._id) {
          setSelectedRoomId(room._id);
          setPage('groups');
        }
      })
      .catch((err) => {
        if (!cancelled) {
          store.showToast(err.message || 'Invalid or expired room invite link', 'info');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [pendingInviteCode, auth.user, store.joinRoomByInviteCode, store.showToast]);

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
      setSelectedRoomId(null);
    }
    setMenuOpen(false);
  };

  const openRoomDetail = (roomId) => {
    setSelectedRoomId(roomId);
    setPage('groups');
    setMenuOpen(false);
  };

  const openAddExpense = (defaultRoomId = null) => {
    setExpenseModalState({ open: true, expense: null, defaultRoomId });
  };

  const openEditExpense = (expense) => {
    setExpenseModalState({ open: true, expense, defaultRoomId: expense.roomId });
  };

  const handleSaveExpense = async (roomId, payload, expenseId) => {
    if (expenseId) {
      await store.updateExpense(roomId, expenseId, payload);
    } else {
      await store.addExpense(roomId, payload);
    }
  };

  const openSettle = (defaultRoomId = null, prefillTransfer = null) => {
    setSettleModalState({ open: true, defaultRoomId, prefillTransfer });
  };

  const handleAuthSuccess = (signedInUser, message) => {
    store.showToast(message);
    if (signedInUser?.name) {
      store.refreshAll();
    }
  };

  if (auth.checking) {
    return (
      <div className="auth-shell">
        <p className="muted-note">Checking session...</p>
      </div>
    );
  }

  if (!auth.user) {
    return (
      <LandingPage
        theme={store.settings.theme}
        onToggleTheme={() =>
          store.updateSettings(
            { theme: store.settings.theme === 'dark' ? 'light' : 'dark' },
            null,
          )
        }
        onLogin={async (creds) => {
          const res = await auth.login(creds);
          if (res.ok) handleAuthSuccess(res.user, `Welcome back, ${res.user.name}`);
          return res;
        }}
        onSignup={async (creds) => {
          const res = await auth.signup(creds);
          if (res.ok) handleAuthSuccess(res.user, `Account created for ${res.user.name}`);
          return res;
        }}
        onGoogleSignIn={async (credential) => {
          const res = await auth.signInWithGoogle(credential);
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
        rooms={store.rooms}
        computed={store.computed}
        currency={store.settings.currency}
        searchQuery={searchQuery}
        onNavigate={navigate}
        onOpenRoom={openRoomDetail}
        onEditExpense={openEditExpense}
        onOpenSettle={openSettle}
      />
    ),
    groups: (
      <Groups
        rooms={store.rooms}
        roomDetails={store.roomDetails}
        memberNameMap={store.memberNameMap}
        groupStats={store.computed.groupStats}
        currentUserId={auth.user?._id}
        searchQuery={searchQuery}
        selectedRoomId={selectedRoomId}
        onSelectRoom={setSelectedRoomId}
        onOpenCreateRoom={() => setCreateRoomOpen(true)}
        onJoinByInviteCode={store.joinRoomByInviteCode}
        onAddExpenseForRoom={(roomId) => openAddExpense(roomId)}
        onEditExpense={openEditExpense}
        onDeleteExpense={store.deleteExpense}
        onAddMember={store.addMember}
        onDeactivateMember={store.deactivateMember}
        onOpenSettle={openSettle}
        onUpdateSettlementStatus={store.updateSettlementStatus}
        onUpdateRecurringBill={store.updateRecurringBill}
        onDeleteRecurringBill={store.deleteRecurringBill}
        onRunDueRecurring={store.runDueRoomRecurring}
        onShowToast={store.showToast}
      />
    ),
    expenses: (
      <Expenses
        expenses={store.expenses}
        rooms={store.rooms}
        searchQuery={searchQuery}
        onEditExpense={openEditExpense}
        onDeleteExpense={store.deleteExpense}
        onOpenAddExpense={() => openAddExpense(null)}
      />
    ),
    personal: (
      <PersonalPage
        items={store.personalExpenses}
        recurringItems={store.recurringPersonal}
        currency={store.settings.currency}
        searchQuery={searchQuery}
        onAdd={store.addPersonalExpense}
        onUpdate={store.updatePersonalExpense}
        onDelete={store.deletePersonalExpense}
        onAddRecurring={store.createRecurringPersonal}
        onUpdateRecurring={store.updateRecurringPersonal}
        onDeleteRecurring={store.deleteRecurringPersonal}
        onRunDueRecurring={store.runDuePersonalRecurring}
        onShowToast={store.showToast}
      />
    ),
    activity: <ActivityPage activity={store.activity} searchQuery={searchQuery} />,
    settings: (
      <SettingsPage
        settings={store.settings}
        onUpdateSettings={store.updateSettings}
        onClearAllData={store.clearLocalSettings}
        onLogout={() => {
          setSelectedRoomId(null);
          setSearchQuery('');
          store.clearWorkspaceState(null);
          auth.logout();
        }}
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
              setSelectedRoomId(null);
              setSearchQuery('');
              store.clearWorkspaceState(null);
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
                      ? 'Search rooms, codes, members...'
                      : 'Search expenses, rooms...'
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
              aria-label="Sync with backend"
              title="Refresh data from MongoDB"
              onClick={store.refreshAll}
            >
              <RefreshCw size={16} className={store.loading ? 'spin' : ''} />
            </button>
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
              onClick={() => openAddExpense(selectedRoomId)}
            >
              <Plus size={18} />
              <span>Add expense</span>
            </button>
          </div>
        </header>

        <main className="page-content">
          {store.apiError && (
            <div className="api-banner" role="alert">
              <AlertCircle size={16} />
              <span>
                <strong>Backend unreachable:</strong> {store.apiError}. Make sure <code>node server/server.js</code> is running on port 5000.
              </span>
              <button className="secondary-button btn-sm" type="button" onClick={store.refreshAll}>
                Retry
              </button>
            </div>
          )}
          {pages[page]}
        </main>
      </div>

      <ExpenseModal
        open={expenseModalState.open}
        onClose={() => setExpenseModalState({ open: false, expense: null, defaultRoomId: null })}
        rooms={store.rooms}
        personalExpenses={store.personalExpenses}
        currentUserId={auth.user?._id}
        defaultCurrency={store.settings.currency}
        initialExpense={expenseModalState.expense}
        defaultRoomId={expenseModalState.defaultRoomId}
        defaultMode={page === 'personal' ? 'personal' : 'room'}
        onSave={handleSaveExpense}
        onSavePersonal={store.addPersonalExpense}
        onSaveRecurringRoom={store.createRecurringBill}
        onSaveRecurringPersonal={store.createRecurringPersonal}
        onOpenCreateRoom={() => setCreateRoomOpen(true)}
      />

      <CreateGroupModal
        open={createRoomOpen}
        onClose={() => setCreateRoomOpen(false)}
        defaultCurrency={store.settings.currency}
        defaultMemberName={store.settings.name}
        defaultMemberUpi={store.settings.upiId}
        onCreate={async (payload) => {
          const created = await store.createRoom(payload);
          openRoomDetail(created._id);
        }}
      />

      <SettleUpModal
        open={settleModalState.open}
        onClose={() =>
          setSettleModalState({ open: false, defaultRoomId: null, prefillTransfer: null })
        }
        rooms={store.rooms}
        defaultRoomId={settleModalState.defaultRoomId}
        prefillTransfer={settleModalState.prefillTransfer}
        onRecordSettlement={store.recordSettlement}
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
