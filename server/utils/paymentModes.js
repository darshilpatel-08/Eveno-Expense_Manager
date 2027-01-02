export const PAYMENT_MODES = Object.freeze([
    'upi',
    'cash',
    'debit_card',
    'credit_card',
    'other',
]);

export const SELECTABLE_PAYMENT_MODES = Object.freeze([
    'upi',
    'cash',
    'debit_card',
    'credit_card',
]);

export const PAYMENT_MODE_LABELS = Object.freeze({
    upi: 'UPI',
    cash: 'Cash',
    debit_card: 'Debit Card',
    credit_card: 'Credit Card',
    other: 'Other',
});

export function isValidPaymentMode(value) {
    return typeof value === 'string' && PAYMENT_MODES.includes(value.trim().toLowerCase());
}

export function clampPaymentMode(value, fallback = 'other') {
    if (typeof value !== 'string') return fallback;
    const normalized = value.trim().toLowerCase().replace(/\s+/g, '_');
    if (PAYMENT_MODES.includes(normalized)) return normalized;
    if (normalized.includes('upi') || normalized.includes('gpay') || normalized.includes('phonepe') || normalized.includes('paytm')) {
        return 'upi';
    }
    if (normalized.includes('credit')) return 'credit_card';
    if (normalized.includes('debit')) return 'debit_card';
    if (normalized.includes('cash')) return 'cash';
    return fallback;
}
