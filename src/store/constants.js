import {
  Briefcase,
  Car,
  GlassWater,
  Home,
  Plane,
  ReceiptText,
  ShoppingCart,
  Utensils,
  Zap,
} from 'lucide-react';

export const CURRENCIES = {
  USD: { code: 'USD', label: 'USD — US Dollar', locale: 'en-US' },
  INR: { code: 'INR', label: 'INR — Indian Rupee', locale: 'en-IN' },
  EUR: { code: 'EUR', label: 'EUR — Euro', locale: 'en-IE' },
  GBP: { code: 'GBP', label: 'GBP — British Pound', locale: 'en-GB' },
};

export function formatMoney(amount, currency = 'INR', options = {}) {
  const cfg = CURRENCIES[currency] || CURRENCIES.INR;
  const formatted = new Intl.NumberFormat(cfg.locale, {
    style: 'currency',
    currency: cfg.code,
    minimumFractionDigits: options.decimals ?? 2,
    maximumFractionDigits: options.decimals ?? 2,
  }).format(Math.abs(amount));
  if (amount < 0) return `-${formatted}`;
  if (options.showPlus && amount > 0) return `+${formatted}`;
  return formatted;
}

export function formatShortDate(isoDate) {
  if (!isoDate) return '';
  const d = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatFullDate(isoDate) {
  if (!isoDate) return '';
  const d = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatActivityTime(isoTimestamp) {
  if (!isoTimestamp) return '';
  const d = new Date(isoTimestamp);
  if (Number.isNaN(d.getTime())) return isoTimestamp;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((today - target) / 86400000);
  const timeStr = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  if (diffDays === 0) return `Today, ${timeStr}`;
  if (diffDays === 1) return `Yesterday, ${timeStr}`;
  return `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ${timeStr}`;
}

export function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function getInitials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const CATEGORIES = [
  { id: 'travel', label: 'Travel & Lodging', icon: Plane, colorClass: 'coral', stroke: 'var(--primary)' },
  { id: 'groceries', label: 'Groceries', icon: ShoppingCart, colorClass: 'green', stroke: 'var(--owed)' },
  { id: 'dining', label: 'Dining & Transit', icon: Utensils, colorClass: 'blue', stroke: 'var(--chart-blue)' },
  { id: 'utilities', label: 'Utilities', icon: Zap, colorClass: 'pink', stroke: 'var(--chart-neutral)' },
  { id: 'other', label: 'Other', icon: ReceiptText, colorClass: 'pink', stroke: 'var(--chart-neutral)' },
];

export const CATEGORY_MAP = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));

export const GROUP_ICONS = {
  plane: Plane,
  home: Home,
  glass: GlassWater,
  utensils: Utensils,
  car: Car,
  briefcase: Briefcase,
};

export const GROUP_COLORS = [
  { id: 'coral', label: 'Indigo' },
  { id: 'green', label: 'Emerald' },
  { id: 'blue', label: 'Slate Blue' },
];

export function getExpenseDisplayStatus(expense) {
  if (expense.status === 'settled') {
    return { key: 'settled', label: 'Settled', className: 'settled' };
  }
  if (expense.status === 'pending') {
    return { key: 'pending', label: 'Pending', className: 'pending' };
  }
  if (expense.paidBy === 'You') {
    return { key: 'owed-to-you', label: 'Owed to you', className: 'settled' };
  }
  return { key: 'you-owe', label: 'You owe', className: 'owed' };
}

export function getExpenseUserShare(expense, group) {
  const splitList = expense.splitAmong?.length ? expense.splitAmong : group?.members || ['You'];
  const share = expense.amount / Math.max(splitList.length, 1);
  return splitList.includes('You') ? share : 0;
}

export function getExpenseNetBalance(expense, group) {
  if (expense.status === 'settled') return 0;
  const userShare = getExpenseUserShare(expense, group);
  if (expense.paidBy === 'You') {
    return expense.amount - userShare;
  }
  return -userShare;
}

export function getMemberBalances(expenses, group) {
  const balances = Object.fromEntries((group?.members || []).map((m) => [m, 0]));
  for (const exp of expenses) {
    if (exp.groupId !== group.id || exp.status === 'settled') continue;
    const splitList = exp.splitAmong?.length ? exp.splitAmong : group.members;
    const share = exp.amount / Math.max(splitList.length, 1);
    if (exp.paidBy in balances) {
      balances[exp.paidBy] += exp.amount;
    } else {
      balances[exp.paidBy] = exp.amount;
    }
    for (const member of splitList) {
      balances[member] = (balances[member] ?? 0) - share;
    }
  }
  return balances;
}

export function todayIsoDate() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function makeId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}
