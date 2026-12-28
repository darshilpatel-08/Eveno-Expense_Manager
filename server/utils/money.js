export const CURRENCY_DECIMALS = Object.freeze({
    INR: 2,
    USD: 2,
    EUR: 2,
    GBP: 2,
    JPY: 0,
});

export const CURRENCY_SYMBOLS = Object.freeze({
    INR: '₹',
    USD: '$',
    EUR: '€',
    GBP: '£',
    JPY: '¥',
});

export function normalizeCurrency(currency = 'INR') {
    const code = String(currency || 'INR').trim().toUpperCase();
    return code;
}

export function getCurrencyDecimals(currency = 'INR') {
    const code = normalizeCurrency(currency);
    if (!Object.hasOwn(CURRENCY_DECIMALS, code)) {
        throw new Error(`Unsupported currency: ${code}`);
    }
    return CURRENCY_DECIMALS[code];
}

export function toMinorUnits(amount, currency = 'INR') {
    const decimals = getCurrencyDecimals(currency);
    const num = Number(amount);
    if (!Number.isFinite(num)) {
        throw new Error(`Invalid monetary amount: ${amount}`);
    }
    const factor = 10 ** decimals;
    return Math.round((num + Math.sign(num) * Number.EPSILON) * factor);
}

export function fromMinorUnits(minor, currency = 'INR') {
    const decimals = getCurrencyDecimals(currency);
    const intVal = Number(minor);
    if (!Number.isFinite(intVal)) {
        throw new Error(`Invalid minor unit amount: ${minor}`);
    }
    const factor = 10 ** decimals;
    return Number((intVal / factor).toFixed(decimals));
}

export function formatMoney(minor, currency = 'INR') {
    const code = normalizeCurrency(currency);
    const decimals = getCurrencyDecimals(code);
    const symbol = CURRENCY_SYMBOLS[code] ?? `${code} `;
    const value = fromMinorUnits(minor, code);
    const absValue = Math.abs(value).toFixed(decimals);
    return value < 0 ? `-${symbol}${absValue}` : `${symbol}${absValue}`;
}

export function allocateLargestRemainder(totalMinor, weights) {
    if (!Number.isInteger(totalMinor) || totalMinor < 0) {
        throw new Error('totalMinor must be a non-negative integer');
    }
    if (!Array.isArray(weights) || weights.length === 0) {
        throw new Error('weights must be a non-empty array');
    }

    const numericWeights = weights.map((w) => {
        const val = Number(w);
        if (!Number.isFinite(val) || val < 0) {
            throw new Error(`Invalid allocation weight: ${w}`);
        }
        return val;
    });

    const weightSum = numericWeights.reduce((acc, val) => acc + val, 0);
    if (weightSum <= 0) {
        throw new Error('Sum of allocation weights must be greater than zero');
    }

    const quotas = numericWeights.map((w, index) => {
        const exact = (totalMinor * w) / weightSum;
        const floor = Math.floor(exact);
        return {
            index,
            floor,
            remainder: exact - floor,
        };
    });

    const allocated = quotas.map((q) => q.floor);
    let remaining = totalMinor - allocated.reduce((acc, val) => acc + val, 0);

    const byRemainder = [...quotas].sort((a, b) => {
        if (Math.abs(b.remainder - a.remainder) > 1e-12) {
            return b.remainder - a.remainder;
        }
        return a.index - b.index;
    });

    for (let i = 0; remaining > 0; i = (i + 1) % byRemainder.length) {
        allocated[byRemainder[i].index] += 1;
        remaining -= 1;
    }

    return allocated;
}
