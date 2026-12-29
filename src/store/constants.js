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
  INR: { code: 'INR', label: 'INR — Indian Rupee', locale: 'en-IN', decimals: 2 },
  USD: { code: 'USD', label: 'USD — US Dollar', locale: 'en-US', decimals: 2 },
  EUR: { code: 'EUR', label: 'EUR — Euro', locale: 'en-IE', decimals: 2 },
  GBP: { code: 'GBP', label: 'GBP — British Pound', locale: 'en-GB', decimals: 2 },
  JPY: { code: 'JPY', label: 'JPY — Japanese Yen', locale: 'ja-JP', decimals: 0 },
};

export function fromMinorUnits(minor, currency = 'INR') {
  const cfg = CURRENCIES[String(currency || 'INR').toUpperCase()] || CURRENCIES.INR;
  const factor = 10 ** cfg.decimals;
  return Number(((Number(minor) || 0) / factor).toFixed(cfg.decimals));
}

export function formatMoney(amount, currency = 'INR', options = {}) {
  const code = String(currency || 'INR').toUpperCase();
  const cfg = CURRENCIES[code] || CURRENCIES.INR;
  const decimals = options.decimals ?? cfg.decimals;
  const formatted = new Intl.NumberFormat(cfg.locale, {
    style: 'currency',
    currency: cfg.code,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Math.abs(Number(amount) || 0));
  if (amount < 0) return `-${formatted}`;
  if (options.showPlus && amount > 0) return `+${formatted}`;
  return formatted;
}

export function formatMinorMoney(minor, currency = 'INR', options = {}) {
  return formatMoney(fromMinorUnits(minor, currency), currency, options);
}

export function formatShortDate(isoDate) {
  if (!isoDate) return '';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatFullDate(isoDate) {
  if (!isoDate) return '';
  const d = new Date(isoDate);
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

export const GROUP_ICONS = {
  plane: Plane,
  home: Home,
  glass: GlassWater,
  utensils: Utensils,
  car: Car,
  briefcase: Briefcase,
};

export const ROOM_CHART_PALETTE = [
  { colorClass: 'coral', stroke: 'var(--primary)' },
  { colorClass: 'green', stroke: 'var(--owed)' },
  { colorClass: 'blue', stroke: 'var(--chart-blue)' },
  { colorClass: 'pink', stroke: 'var(--chart-neutral)' },
];

export function makeId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
