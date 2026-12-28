import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CATEGORY_MAP,
  formatMoney,
  getExpenseNetBalance,
  getExpenseUserShare,
  makeId,
  todayIsoDate,
} from './constants.js';

const STORAGE_KEY = 'eveno-app-state-v3';

function createInitialState() {
  return {
    settings: {
      name: '',
      email: '',
      currency: 'INR',
      photoUrl: '',
      theme: 'light',
      upiId: '',
      notifications: {
        expenseAdded: true,
        settlementReceived: true,
        weeklyDigest: false,
        reminders: true,
      },
      security: {
        twoFactor: false,
        sessionTimeout: '30m',
        lastPasswordChange: '',
      },
    },
    groups: [],
    expenses: [],
    activity: [],
  };
}

function loadState() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw);
    const defaults = createInitialState();
    return {
      settings: {
        ...defaults.settings,
        ...parsed.settings,
        notifications: { ...defaults.settings.notifications, ...parsed.settings?.notifications },
        security: { ...defaults.settings.security, ...parsed.settings?.security },
      },
      groups: Array.isArray(parsed.groups) ? parsed.groups : [],
      expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
      activity: Array.isArray(parsed.activity) ? parsed.activity : [],
    };
  } catch {
    return createInitialState();
  }
}

export function useEvenoStore() {
  const [state, setState] = useState(loadState);
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, tone = 'success') => {
    const id = makeId('toast');
    setToast({ id, message, tone });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(null), 3000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  useEffect(() => {
    const isDark = state.settings.theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', isDark ? '#0d1117' : '#f8fafc');
    }
  }, [state.settings.theme]);

  const groupMap = useMemo(
    () => Object.fromEntries(state.groups.map((g) => [g.id, g])),
    [state.groups],
  );

  const computed = useMemo(() => {
    let totalVolume = 0;
    let userShareTotal = 0;
    let netBalance = 0;
    let owedToYou = 0;
    let youOwe = 0;
    let pendingAmount = 0;
    const categoryTotals = {};
    const groupStats = {};

    for (const group of state.groups) {
      groupStats[group.id] = {
        totalSpent: 0,
        netBalance: 0,
        pendingAmount: 0,
        openCount: 0,
        expenseCount: 0,
      };
    }

    for (const exp of state.expenses) {
      const group = groupMap[exp.groupId];
      const share = getExpenseUserShare(exp, group);
      const net = getExpenseNetBalance(exp, group);

      totalVolume += exp.amount;
      userShareTotal += share;

      if (exp.status === 'open') {
        netBalance += net;
        if (net > 0) owedToYou += net;
        if (net < 0) youOwe += Math.abs(net);
      } else if (exp.status === 'pending') {
        pendingAmount += Math.abs(net);
      }

      const catKey = exp.category === 'utilities' ? 'utilities' : (CATEGORY_MAP[exp.category] ? exp.category : 'other');
      categoryTotals[catKey] = (categoryTotals[catKey] || 0) + exp.amount;

      if (groupStats[exp.groupId]) {
        const gs = groupStats[exp.groupId];
        gs.totalSpent += exp.amount;
        gs.expenseCount += 1;
        if (exp.status === 'open') {
          gs.netBalance += net;
          gs.openCount += 1;
        } else if (exp.status === 'pending') {
          gs.pendingAmount += Math.abs(net);
          gs.openCount += 1;
        }
      }
    }

    const spendingSlices = ['travel', 'groceries', 'dining', 'utilities', 'other']
      .filter((key) => (categoryTotals[key] || 0) > 0)
      .map((key) => ({
        key,
        label: CATEGORY_MAP[key].label,
        colorClass: CATEGORY_MAP[key].colorClass,
        stroke: CATEGORY_MAP[key].stroke,
        amount: categoryTotals[key],
        percent: totalVolume > 0 ? (categoryTotals[key] / totalVolume) * 100 : 0,
      }));

    return {
      totalVolume,
      userShareTotal,
      netBalance,
      owedToYou,
      youOwe,
      pendingAmount,
      spendingSlices,
      groupStats,
    };
  }, [state.expenses, state.groups, groupMap]);

  const appendActivity = (prev, entry) => [
    { id: makeId('act'), timestamp: new Date().toISOString(), ...entry },
    ...prev.activity,
  ];

  const addExpense = useCallback(
    (payload) => {
      let created = false;
      setState((prev) => {
        const group = prev.groups.find((g) => g.id === payload.groupId) || prev.groups[0];
        if (!group) return prev;
        created = true;
        const expense = {
          id: makeId('exp'),
          name: payload.name.trim(),
          groupId: group.id,
          date: payload.date || todayIsoDate(),
          paidBy: payload.paidBy || 'You',
          amount: Number(payload.amount),
          category: payload.category || 'other',
          status: payload.status || 'open',
          splitAmong:
            payload.splitAmong && payload.splitAmong.length > 0
              ? payload.splitAmong
              : group.members,
        };
        return {
          ...prev,
          expenses: [expense, ...prev.expenses],
          activity: appendActivity(prev, {
            type: 'expense',
            title: `${expense.name} was added`,
            detail: `${expense.paidBy} · ${group.name} · ${formatMoney(expense.amount, prev.settings.currency)}`,
            tone: 'coral',
          }),
        };
      });
      if (created) {
        showToast('Expense added');
      } else {
        showToast('Create a group first', 'info');
      }
    },
    [showToast],
  );

  const updateExpense = useCallback(
    (id, payload) => {
      setState((prev) => {
        const target = prev.expenses.find((e) => e.id === id);
        if (!target) return prev;
        const group = prev.groups.find((g) => g.id === (payload.groupId || target.groupId));
        const updated = {
          ...target,
          ...payload,
          name: (payload.name ?? target.name).trim(),
          amount: payload.amount !== undefined ? Number(payload.amount) : target.amount,
          splitAmong:
            payload.splitAmong && payload.splitAmong.length > 0
              ? payload.splitAmong
              : target.splitAmong,
        };
        return {
          ...prev,
          expenses: prev.expenses.map((e) => (e.id === id ? updated : e)),
          activity: appendActivity(prev, {
            type: 'expense',
            title: `${updated.name} was updated`,
            detail: `${group?.name || 'Group'} · ${formatMoney(updated.amount, prev.settings.currency)}`,
            tone: 'blue',
          }),
        };
      });
      showToast('Expense updated');
    },
    [showToast],
  );

  const deleteExpense = useCallback(
    (id) => {
      setState((prev) => {
        const target = prev.expenses.find((e) => e.id === id);
        if (!target) return prev;
        const group = prev.groups.find((g) => g.id === target.groupId);
        return {
          ...prev,
          expenses: prev.expenses.filter((e) => e.id !== id),
          activity: appendActivity(prev, {
            type: 'expense',
            title: `${target.name} was deleted`,
            detail: `${group?.name || 'Group'} · ${formatMoney(target.amount, prev.settings.currency)}`,
            tone: 'coral',
          }),
        };
      });
      showToast('Expense deleted', 'info');
    },
    [showToast],
  );

  const toggleExpenseSettled = useCallback(
    (id) => {
      let nextStatus = 'settled';
      setState((prev) => {
        const target = prev.expenses.find((e) => e.id === id);
        if (!target) return prev;
        nextStatus = target.status === 'settled' ? 'open' : 'settled';
        const group = prev.groups.find((g) => g.id === target.groupId);
        return {
          ...prev,
          expenses: prev.expenses.map((e) => (e.id === id ? { ...e, status: nextStatus } : e)),
          activity: appendActivity(prev, {
            type: 'settlement',
            title:
              nextStatus === 'settled'
                ? `${target.name} was settled`
                : `${target.name} was reopened`,
            detail: `${group?.name || 'Group'} · ${formatMoney(target.amount, prev.settings.currency)}`,
            tone: nextStatus === 'settled' ? 'green' : 'blue',
          }),
        };
      });
      showToast(nextStatus === 'settled' ? 'Marked as settled' : 'Marked as unsettled');
    },
    [showToast],
  );

  const createGroup = useCallback(
    ({ name, icon, color, members }) => {
      const cleanedMembers = Array.from(
        new Set(['You', ...(members || []).map((m) => m.trim()).filter(Boolean)]),
      );
      const group = {
        id: makeId('grp'),
        name: name.trim(),
        icon: icon || 'briefcase',
        color: color || 'coral',
        members: cleanedMembers,
      };
      setState((prev) => ({
        ...prev,
        groups: [...prev.groups, group],
        activity: appendActivity(prev, {
          type: 'group',
          title: `${group.name} group created`,
          detail: `${group.members.length} members`,
          tone: 'blue',
        }),
      }));
      showToast(`Created "${group.name}"`);
      return group;
    },
    [showToast],
  );

  const addMemberToGroup = useCallback(
    (groupId, memberName) => {
      const clean = memberName.trim();
      if (!clean) return;
      let added = false;
      setState((prev) => {
        const group = prev.groups.find((g) => g.id === groupId);
        if (!group || group.members.some((m) => m.toLowerCase() === clean.toLowerCase())) {
          return prev;
        }
        added = true;
        return {
          ...prev,
          groups: prev.groups.map((g) =>
            g.id === groupId ? { ...g, members: [...g.members, clean] } : g,
          ),
          activity: appendActivity(prev, {
            type: 'member',
            title: `${clean} joined ${group.name}`,
            detail: 'Added to expense group',
            tone: 'blue',
          }),
        };
      });
      if (added) {
        showToast(`${clean} added to group`);
      } else {
        showToast(`${clean} is already in this group`, 'info');
      }
    },
    [showToast],
  );

  const removeMemberFromGroup = useCallback(
    (groupId, memberName) => {
      if (memberName === 'You') return;
      setState((prev) => {
        const group = prev.groups.find((g) => g.id === groupId);
        if (!group) return prev;
        return {
          ...prev,
          groups: prev.groups.map((g) =>
            g.id === groupId
              ? { ...g, members: g.members.filter((m) => m !== memberName) }
              : g,
          ),
          activity: appendActivity(prev, {
            type: 'member',
            title: `${memberName} removed from ${group.name}`,
            detail: 'Updated group members',
            tone: 'coral',
          }),
        };
      });
      showToast(`${memberName} removed`, 'info');
    },
    [showToast],
  );

  const settleGroup = useCallback(
    (groupId, method = 'Bank / Cash') => {
      let settledCount = 0;
      setState((prev) => {
        const group = prev.groups.find((g) => g.id === groupId);
        if (!group) return prev;
        const targets = prev.expenses.filter((e) => e.groupId === groupId && e.status !== 'settled');
        settledCount = targets.length;
        if (settledCount === 0) return prev;
        return {
          ...prev,
          expenses: prev.expenses.map((e) =>
            e.groupId === groupId && e.status !== 'settled' ? { ...e, status: 'settled' } : e,
          ),
          activity: appendActivity(prev, {
            type: 'settlement',
            title: `${group.name} settled up`,
            detail: `${settledCount} expense${settledCount === 1 ? '' : 's'} settled via ${method}`,
            tone: 'green',
          }),
        };
      });
      showToast(
        settledCount > 0 ? `Settled ${settledCount} expense${settledCount === 1 ? '' : 's'}` : 'Already settled up',
      );
    },
    [showToast],
  );

  const settleAll = useCallback(
    (method = 'Bank / Cash') => {
      let settledCount = 0;
      setState((prev) => {
        const targets = prev.expenses.filter((e) => e.status !== 'settled');
        settledCount = targets.length;
        if (settledCount === 0) return prev;
        return {
          ...prev,
          expenses: prev.expenses.map((e) =>
            e.status !== 'settled' ? { ...e, status: 'settled' } : e,
          ),
          activity: appendActivity(prev, {
            type: 'settlement',
            title: 'All balances settled up',
            detail: `${settledCount} expense${settledCount === 1 ? '' : 's'} marked settled via ${method}`,
            tone: 'green',
          }),
        };
      });
      showToast(
        settledCount > 0 ? `Settled ${settledCount} expense${settledCount === 1 ? '' : 's'}` : 'Nothing left to settle',
      );
    },
    [showToast],
  );

  const updateSettings = useCallback(
    (patch, toastMessage = 'Settings saved') => {
      setState((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          ...patch,
          notifications: patch.notifications
            ? { ...prev.settings.notifications, ...patch.notifications }
            : prev.settings.notifications,
          security: patch.security
            ? { ...prev.settings.security, ...patch.security }
            : prev.settings.security,
        },
      }));
      if (toastMessage) showToast(toastMessage);
    },
    [showToast],
  );

  const clearAllData = useCallback(() => {
    setState((prev) => ({
      ...createInitialState(),
      settings: {
        ...createInitialState().settings,
        name: prev.settings.name,
        email: prev.settings.email,
        photoUrl: prev.settings.photoUrl,
        theme: prev.settings.theme,
        currency: prev.settings.currency,
      },
    }));
    showToast('All workspace data cleared', 'info');
  }, [showToast]);

  return {
    ...state,
    groupMap,
    computed,
    toast,
    dismissToast: () => setToast(null),
    showToast,
    addExpense,
    updateExpense,
    deleteExpense,
    toggleExpenseSettled,
    createGroup,
    addMemberToGroup,
    removeMemberFromGroup,
    settleGroup,
    settleAll,
    updateSettings,
    clearAllData,
  };
}
