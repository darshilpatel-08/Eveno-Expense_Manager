import { useCallback, useEffect, useMemo, useState } from 'react';
import { evenoApi } from '../services/api.js';
import {
  ROOM_CHART_PALETTE,
  formatMinorMoney,
  fromMinorUnits,
  makeId,
} from './constants.js';

const THEME_KEY = 'eveno-theme-v1';

function createInitialSettings(authUser = null) {
  let savedTheme = 'light';
  try {
    savedTheme = window.localStorage.getItem(THEME_KEY) || 'light';
  } catch {
    savedTheme = 'light';
  }
  return {
    name: authUser?.name || '',
    email: authUser?.email || '',
    currency: 'INR',
    photoUrl: authUser?.photoUrl || '',
    theme: savedTheme,
    upiId: authUser?.upiId || '',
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
  };
}

export function useEvenoStore(authUser) {
  const userId = authUser?._id || null;
  const [settings, setSettings] = useState(() => createInitialSettings(authUser));
  const [rooms, setRooms] = useState([]);
  const [roomDetails, setRoomDetails] = useState({});
  const [personalExpenses, setPersonalExpenses] = useState([]);
  const [recurringPersonal, setRecurringPersonal] = useState([]);
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState('');
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, tone = 'success') => {
    setToast({ id: makeId('toast'), message, tone });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Persist only theme globally; clear all room/expense/profile state on logout or user switch
  useEffect(() => {
    const isDark = settings.theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    try {
      window.localStorage.setItem(THEME_KEY, settings.theme);
    } catch {
      // Ignore storage errors
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', isDark ? '#0d1117' : '#f8fafc');
    }
  }, [settings.theme]);

  const clearWorkspaceState = useCallback((nextUser = null) => {
    setRooms([]);
    setRoomDetails({});
    setPersonalExpenses([]);
    setRecurringPersonal([]);
    setApiError('');
    setSettings(createInitialSettings(nextUser));
  }, []);

  const fetchSingleRoom = useCallback(
    async (roomId) => {
      try {
        const [detailRes, balancesRes, recurringRes] = await Promise.all([
          evenoApi.getRoom(roomId),
          evenoApi.getBalances(roomId),
          evenoApi.listRecurringBills(roomId).catch(() => ({ data: { recurringBills: [] } })),
        ]);
        const fetchedRoom = detailRes.data.room;
        setRooms((prev) => {
          const exists = prev.some((r) => r._id === fetchedRoom._id);
          if (!exists) return [fetchedRoom, ...prev];
          return prev.map((r) => (r._id === fetchedRoom._id ? fetchedRoom : r));
        });
        setRoomDetails((prev) => ({
          ...prev,
          [roomId]: {
            expenses: detailRes.data.expenses || [],
            settlements: detailRes.data.settlements || [],
            balancesData: balancesRes.data,
            recurringBills: recurringRes.data.recurringBills || [],
          },
        }));
        return fetchedRoom;
      } catch (err) {
        if (err.status === 403) {
          setRooms((prev) => prev.filter((r) => r._id !== roomId));
          setRoomDetails((prev) => {
            const copy = { ...prev };
            delete copy[roomId];
            return copy;
          });
          showToast('Access denied (403): you are not a member of this room.', 'info');
        }
        throw err;
      }
    },
    [showToast],
  );

  const refreshAll = useCallback(async () => {
    if (!userId) {
      setRooms([]);
      setRoomDetails({});
      setPersonalExpenses([]);
      setApiError('');
      setLoading(false);
      return;
    }

    setLoading(true);
    setApiError('');
    try {
      const [roomsRes, personalRes, recurringPersonalRes] = await Promise.all([
        evenoApi.listRooms(),
        evenoApi.listPersonalExpenses(),
        evenoApi.listRecurringPersonal().catch(() => ({ data: { recurringPersonal: [] } })),
      ]);
      const list = roomsRes.data.rooms || [];
      setRooms(list);
      setPersonalExpenses(personalRes.data.personalExpenses || []);
      setRecurringPersonal(recurringPersonalRes.data.recurringPersonal || []);

      const entries = await Promise.all(
        list.map(async (room) => {
          try {
            const [detailRes, balancesRes, recurringRes] = await Promise.all([
              evenoApi.getRoom(room._id),
              evenoApi.getBalances(room._id),
              evenoApi.listRecurringBills(room._id).catch(() => ({ data: { recurringBills: [] } })),
            ]);
            return [
              room._id,
              {
                expenses: detailRes.data.expenses || [],
                settlements: detailRes.data.settlements || [],
                balancesData: balancesRes.data,
                recurringBills: recurringRes.data.recurringBills || [],
              },
            ];
          } catch (err) {
            if (err.status === 403) return null;
            throw err;
          }
        }),
      );

      setRoomDetails(Object.fromEntries(entries.filter(Boolean)));
    } catch (err) {
      if (err.status === 403) {
        setApiError('Access denied (403): you do not have permission to view this resource.');
      } else {
        setApiError(err.message || 'Unable to connect to the backend API (http://localhost:5000).');
      }
    } finally {
      setLoading(false);
    }
  }, [userId]);

  // Whenever auth user changes (login / logout / switch account), wipe state first then reload scoped data
  useEffect(() => {
    clearWorkspaceState(authUser);
    if (userId) {
      refreshAll();
    }
  }, [userId]); // eslint-disable-line react-hooks/exhaustive-deps

  const roomMap = useMemo(
    () => Object.fromEntries(rooms.map((r) => [r._id, r])),
    [rooms],
  );

  const memberNameMap = useMemo(() => {
    const map = {};
    for (const room of rooms) {
      for (const member of room.members || []) {
        map[String(member._id)] = member;
      }
    }
    return map;
  }, [rooms]);

  const expenses = useMemo(() => {
    const list = [];
    for (const room of rooms) {
      const detail = roomDetails[room._id];
      for (const exp of detail?.expenses || []) {
        list.push({
          ...exp,
          roomName: room.name,
          roomCurrency: room.currency,
          paidByName: memberNameMap[String(exp.paidBy)]?.name || 'Unknown',
          amount: fromMinorUnits(exp.totalBaseAmount, exp.currency || room.currency),
        });
      }
    }
    return list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }, [rooms, roomDetails, memberNameMap]);

  const settlements = useMemo(() => {
    const list = [];
    for (const room of rooms) {
      const detail = roomDetails[room._id];
      for (const s of detail?.settlements || []) {
        list.push({
          ...s,
          roomName: room.name,
          roomCurrency: room.currency,
          fromName: memberNameMap[String(s.fromMemberId)]?.name || 'Unknown',
          toName: memberNameMap[String(s.toMemberId)]?.name || 'Unknown',
          amount: fromMinorUnits(s.baseAmount, s.currency || room.currency),
        });
      }
    }
    return list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }, [rooms, roomDetails, memberNameMap]);

  const activity = useMemo(() => {
    const events = [];

    for (const exp of expenses) {
      events.push({
        id: `exp-create-${exp._id}`,
        type: 'expense',
        title: `${exp.title} was added`,
        detail: `${exp.paidByName} · ${exp.roomName} · ${formatMinorMoney(exp.totalBaseAmount, exp.currency)}`,
        timestamp: exp.createdAt,
        tone: 'coral',
      });
      for (let i = 0; i < (exp.editHistory || []).length; i += 1) {
        const entry = exp.editHistory[i];
        events.push({
          id: `exp-edit-${exp._id}-${i}`,
          type: 'expense',
          title: `${exp.title} was edited`,
          detail: `${exp.roomName} · ${entry.summary}`,
          timestamp: entry.editedAt || exp.updatedAt,
          tone: 'blue',
        });
      }
    }

    for (const s of settlements) {
      events.push({
        id: `settle-${s._id}`,
        type: 'settlement',
        title:
          s.status === 'completed'
            ? `${s.fromName} paid ${s.toName}`
            : `Pending payment: ${s.fromName} → ${s.toName}`,
        detail: `${s.roomName} · ${formatMinorMoney(s.baseAmount, s.currency)}${s.note ? ` · ${s.note}` : ''}`,
        timestamp: s.updatedAt || s.createdAt,
        tone: s.status === 'completed' ? 'green' : 'blue',
      });
    }

    for (const room of rooms) {
      events.push({
        id: `room-create-${room._id}`,
        type: 'group',
        title: `Room "${room.name}" created`,
        detail: `${room.members.length} members · Code: ${room.inviteCode}`,
        timestamp: room.createdAt,
        tone: 'blue',
      });
    }

    return events.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  }, [expenses, settlements, rooms]);

  const computed = useMemo(() => {
    let totalVolume = 0;
    let totalMembers = 0;
    let pendingSettlementCount = 0;
    let openTransferCount = 0;
    let userOwedTotal = 0;
    let userToPayTotal = 0;
    let userTransactionsNeeded = 0;
    const groupStats = {};

    for (const room of rooms) {
      const detail = roomDetails[room._id];
      const roomExpenses = detail?.expenses || [];
      const roomSettlements = detail?.settlements || [];
      const balancesData = detail?.balancesData;

      const roomTotalMinor = roomExpenses.reduce((acc, e) => acc + (e.totalBaseAmount || 0), 0);
      const roomTotal = fromMinorUnits(roomTotalMinor, room.currency);
      const pendingCount = roomSettlements.filter((s) => s.status === 'pending').length;
      const suggested = balancesData?.settlements || [];
      const balances = balancesData?.balances || [];

      const myMember = room.members.find(
        (m) => m.userId && userId && String(m.userId) === String(userId),
      );
      const myMemberId = myMember ? String(myMember._id) : null;
      const myBalanceEntry = myMemberId
        ? balances.find((b) => String(b.memberId) === myMemberId)
        : null;
      const myNetMinor = myBalanceEntry?.netBaseAmount || 0;
      const myShareMinor = myMemberId
        ? roomExpenses.reduce((acc, exp) => {
            const mine = (exp.splits || []).find(
              (s) => String(s.memberId) === myMemberId,
            );
            return acc + (mine ? Number(mine.baseAmount) || 0 : 0);
          }, 0)
        : 0;
      const myShare = fromMinorUnits(myShareMinor, room.currency);
      const myOwed = myNetMinor > 0 ? fromMinorUnits(myNetMinor, room.currency) : 0;
      const myToPay = myNetMinor < 0 ? fromMinorUnits(Math.abs(myNetMinor), room.currency) : 0;
      const myTransfers = myMemberId
        ? suggested.filter(
            (t) =>
              String(t.fromMemberId) === myMemberId ||
              String(t.toMemberId) === myMemberId,
          ).length
        : 0;

      totalVolume += roomTotal;
      totalMembers += room.members.length;
      pendingSettlementCount += pendingCount;
      openTransferCount += suggested.length;
      userOwedTotal += myOwed;
      userToPayTotal += myToPay;
      userTransactionsNeeded += myTransfers;

      groupStats[room._id] = {
        totalSpent: roomTotal,
        totalSpentMinor: roomTotalMinor,
        myShare,
        myShareMinor,
        expenseCount: roomExpenses.length,
        pendingCount,
        suggestedCount: suggested.length,
        myNetMinor,
        myOwed,
        myToPay,
        myTransfers,
        zeroSumCheck: balancesData?.zeroSumCheck ?? true,
        whatsappSummary: balancesData?.whatsappSummary || '',
        optimization: balancesData?.optimization || null,
        pendingSettlementsCount: balancesData?.pendingSettlementsCount || 0,
        hasPendingSettlements: Boolean(balancesData?.hasPendingSettlements),
        balances,
        settlements: suggested,
      };
    }

    const personalTotal = personalExpenses
      .filter((p) => (p.type || 'expense') === 'expense')
      .reduce((acc, p) => acc + fromMinorUnits(p.baseAmount, p.currency), 0);

    const spendingSlices = rooms
      .map((room, idx) => {
        const gs = groupStats[room._id];
        const palette = ROOM_CHART_PALETTE[idx % ROOM_CHART_PALETTE.length];
        return {
          key: room._id,
          label: room.name,
          colorClass: palette.colorClass,
          stroke: palette.stroke,
          amount: gs?.totalSpent || 0,
          currency: room.currency,
          percent: totalVolume > 0 ? ((gs?.totalSpent || 0) / totalVolume) * 100 : 0,
        };
      })
      .filter((s) => s.amount > 0);

    return {
      totalVolume,
      totalMembers,
      pendingSettlementCount,
      openTransferCount,
      userOwedTotal,
      userToPayTotal,
      userNetBalance: userOwedTotal - userToPayTotal,
      userTransactionsNeeded,
      personalTotal,
      spendingSlices,
      groupStats,
    };
  }, [rooms, roomDetails, personalExpenses, userId]);

  const createRoom = useCallback(
    async ({ name, currency, members }) => {
      const res = await evenoApi.createRoom({ name, currency, members });
      const room = res.data.room;
      await fetchSingleRoom(room._id);
      showToast(`Created room "${room.name}"`);
      return room;
    },
    [fetchSingleRoom, showToast],
  );

  const joinRoomByInviteCode = useCallback(
    async (inviteCode) => {
      const res = await evenoApi.joinRoom(inviteCode);
      const room = res.data.room;
      await fetchSingleRoom(room._id);
      showToast(res.alreadyMember ? `Opened room "${room.name}"` : `Joined room "${room.name}"`);
      return room;
    },
    [fetchSingleRoom, showToast],
  );

  const addMember = useCallback(
    async (roomId, { name, upiId, email }) => {
      await evenoApi.addMember(roomId, { name, upiId, email });
      await fetchSingleRoom(roomId);
      showToast(`${name.trim()} added to room`);
    },
    [fetchSingleRoom, showToast],
  );

  const deactivateMember = useCallback(
    async (roomId, memberId, memberName) => {
      await evenoApi.deactivateMember(roomId, memberId);
      await fetchSingleRoom(roomId);
      showToast(`${memberName || 'Member'} deactivated`, 'info');
    },
    [fetchSingleRoom, showToast],
  );

  const addExpense = useCallback(
    async (roomId, payload, idempotencyKey) => {
      const key = idempotencyKey || makeId('idem');
      const res = await evenoApi.addExpense(roomId, payload, key);
      await fetchSingleRoom(roomId);
      showToast(res.idempotentReplay ? 'Expense already recorded' : 'Expense saved to database');
      return res.data.expense;
    },
    [fetchSingleRoom, showToast],
  );

  const updateExpense = useCallback(
    async (roomId, expenseId, payload) => {
      const res = await evenoApi.updateExpense(roomId, expenseId, payload);
      await fetchSingleRoom(roomId);
      showToast('Expense updated');
      return res.data.expense;
    },
    [fetchSingleRoom, showToast],
  );

  const deleteExpense = useCallback(
    async (roomId, expenseId) => {
      await evenoApi.deleteExpense(roomId, expenseId);
      await fetchSingleRoom(roomId);
      showToast('Expense deleted', 'info');
    },
    [fetchSingleRoom, showToast],
  );

  const recordSettlement = useCallback(
    async (roomId, payload) => {
      const res = await evenoApi.createSettlement(roomId, payload);
      await fetchSingleRoom(roomId);
      showToast(
        payload.status === 'pending'
          ? 'Pending settlement recorded'
          : 'Settlement completed',
      );
      return res.data.settlement;
    },
    [fetchSingleRoom, showToast],
  );

  const updateSettlementStatus = useCallback(
    async (roomId, settlementId, status) => {
      await evenoApi.updateSettlement(roomId, settlementId, { status });
      await fetchSingleRoom(roomId);
      showToast(`Settlement marked ${status}`);
    },
    [fetchSingleRoom, showToast],
  );

  const addPersonalExpense = useCallback(
    async (payload) => {
      const res = await evenoApi.createPersonalExpense(payload);
      setPersonalExpenses((prev) => [res.data.personalExpense, ...prev]);
      showToast('Personal expense added');
      return res.data.personalExpense;
    },
    [showToast],
  );

  const updatePersonalExpense = useCallback(
    async (id, payload) => {
      const res = await evenoApi.updatePersonalExpense(id, payload);
      setPersonalExpenses((prev) =>
        prev.map((item) => (item._id === id ? res.data.personalExpense : item)),
      );
      showToast('Personal expense updated');
      return res.data.personalExpense;
    },
    [showToast],
  );

  const deletePersonalExpense = useCallback(
    async (id) => {
      await evenoApi.deletePersonalExpense(id);
      setPersonalExpenses((prev) => prev.filter((item) => item._id !== id));
      showToast('Personal expense deleted', 'info');
    },
    [showToast],
  );

  // Room recurring bills CRUD
  const createRecurringBill = useCallback(
    async (roomId, payload) => {
      const res = await evenoApi.createRecurringBill(roomId, payload);
      await fetchSingleRoom(roomId);
      const count = res.data.generatedCount || 0;
      showToast(
        count > 0
          ? `Recurring bill created (${count} expense${count === 1 ? '' : 's'} generated)`
          : 'Recurring bill scheduled',
      );
      return res.data.recurringBill;
    },
    [fetchSingleRoom, showToast],
  );

  const updateRecurringBill = useCallback(
    async (roomId, recurringId, payload) => {
      const res = await evenoApi.updateRecurringBill(roomId, recurringId, payload);
      await fetchSingleRoom(roomId);
      showToast(
        payload.isActive === false
          ? 'Recurring bill paused'
          : payload.isActive === true
            ? 'Recurring bill resumed'
            : 'Recurring bill updated',
      );
      return res.data.recurringBill;
    },
    [fetchSingleRoom, showToast],
  );

  const deleteRecurringBill = useCallback(
    async (roomId, recurringId) => {
      await evenoApi.deleteRecurringBill(roomId, recurringId);
      await fetchSingleRoom(roomId);
      showToast('Recurring bill deleted', 'info');
    },
    [fetchSingleRoom, showToast],
  );

  const runDueRoomRecurring = useCallback(
    async (roomId) => {
      const res = await evenoApi.runDueRecurringBills(roomId);
      await fetchSingleRoom(roomId);
      const count = res.data.generatedCount || 0;
      showToast(
        count > 0
          ? `Generated ${count} due expense${count === 1 ? '' : 's'}`
          : 'No recurring bills due today',
        'info',
      );
    },
    [fetchSingleRoom, showToast],
  );

  // Personal recurring CRUD (expense & income)
  const refreshPersonal = useCallback(async () => {
    const [personalRes, recRes] = await Promise.all([
      evenoApi.listPersonalExpenses(),
      evenoApi.listRecurringPersonal(),
    ]);
    setPersonalExpenses(personalRes.data.personalExpenses || []);
    setRecurringPersonal(recRes.data.recurringPersonal || []);
  }, []);

  const createRecurringPersonal = useCallback(
    async (payload) => {
      const res = await evenoApi.createRecurringPersonal(payload);
      await refreshPersonal();
      const count = res.data.generatedCount || 0;
      showToast(
        count > 0
          ? `Recurring ${payload.type || 'expense'} saved (${count} generated)`
          : `Recurring ${payload.type || 'expense'} scheduled`,
      );
      return res.data.recurringPersonal;
    },
    [refreshPersonal, showToast],
  );

  const updateRecurringPersonal = useCallback(
    async (recurringId, payload) => {
      const res = await evenoApi.updateRecurringPersonal(recurringId, payload);
      await refreshPersonal();
      showToast(
        payload.isActive === false
          ? 'Recurring rule paused'
          : payload.isActive === true
            ? 'Recurring rule resumed'
            : 'Recurring rule updated',
      );
      return res.data.recurringPersonal;
    },
    [refreshPersonal, showToast],
  );

  const deleteRecurringPersonal = useCallback(
    async (recurringId) => {
      await evenoApi.deleteRecurringPersonal(recurringId);
      await refreshPersonal();
      showToast('Recurring rule deleted', 'info');
    },
    [refreshPersonal, showToast],
  );

  const runDuePersonalRecurring = useCallback(async () => {
    const res = await evenoApi.runDueRecurringPersonal();
    await refreshPersonal();
    const count = res.data.generatedCount || 0;
    showToast(
      count > 0
        ? `Generated ${count} due entr${count === 1 ? 'y' : 'ies'}`
        : 'No recurring items due today',
      'info',
    );
  }, [refreshPersonal, showToast]);

  const updateSettings = useCallback(
    (patch, toastMessage = 'Settings saved') => {
      setSettings((prev) => ({
        ...prev,
        ...patch,
        notifications: patch.notifications
          ? { ...prev.notifications, ...patch.notifications }
          : prev.notifications,
        security: patch.security
          ? { ...prev.security, ...patch.security }
          : prev.security,
      }));

      // Sync profile fields (name, upiId, photoUrl) to backend User document when signed in
      if (userId && (patch.name !== undefined || patch.upiId !== undefined || patch.photoUrl !== undefined)) {
        const profilePatch = {};
        if (patch.name !== undefined) profilePatch.name = patch.name;
        if (patch.upiId !== undefined) profilePatch.upiId = patch.upiId;
        if (patch.photoUrl !== undefined) profilePatch.photoUrl = patch.photoUrl;
        evenoApi.updateMe(profilePatch).catch(() => {});
      }

      if (toastMessage) showToast(toastMessage);
    },
    [userId, showToast],
  );

  const clearLocalSettings = useCallback(() => {
    setSettings((prev) => ({
      ...createInitialSettings(authUser),
      theme: prev.theme,
    }));
    showToast('Local preferences cleared', 'info');
  }, [authUser, showToast]);

  return {
    settings,
    rooms,
    roomMap,
    roomDetails,
    memberNameMap,
    expenses,
    personalExpenses,
    recurringPersonal,
    settlements,
    activity,
    computed,
    loading,
    apiError,
    toast,
    dismissToast: () => setToast(null),
    showToast,
    refreshAll,
    clearWorkspaceState,
    createRoom,
    joinRoomByInviteCode,
    addMember,
    deactivateMember,
    addExpense,
    updateExpense,
    deleteExpense,
    recordSettlement,
    updateSettlementStatus,
    addPersonalExpense,
    updatePersonalExpense,
    deletePersonalExpense,
    createRecurringBill,
    updateRecurringBill,
    deleteRecurringBill,
    runDueRoomRecurring,
    createRecurringPersonal,
    updateRecurringPersonal,
    deleteRecurringPersonal,
    runDuePersonalRecurring,
    updateSettings,
    clearLocalSettings,
  };
}
