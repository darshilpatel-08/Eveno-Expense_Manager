const MONTH_LABELS = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export function isValidTimeZone(tz) {
    if (typeof tz !== 'string' || !tz.trim()) return false;
    try {
        Intl.DateTimeFormat(undefined, { timeZone: tz.trim() });
        return true;
    } catch {
        return false;
    }
}

export function getDatePartsInTz(dateInput, tz = 'Asia/Kolkata') {
    const d = new Date(dateInput);
    const formatter = new Intl.DateTimeFormat('en-CA', {
        timeZone: tz,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    });
    const parts = formatter.formatToParts(d);
    const year = Number(parts.find((p) => p.type === 'year')?.value);
    const month = Number(parts.find((p) => p.type === 'month')?.value);
    const day = Number(parts.find((p) => p.type === 'day')?.value);
    return {
        year,
        month,
        day,
        key: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    };
}

export function getDaysInMonth(year, month) {
    return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function createEmptyBucket(key, label) {
    return {
        key,
        label,
        totalBaseAmount: 0,
        personalBaseAmount: 0,
        roomBaseAmount: 0,
    };
}

/**
 * Normalize raw aggregated rows into zero-filled daily or monthly series + summary.
 * Each row: { bucketKey, source: 'personal' | 'room', baseAmount: number }
 */
export function buildAnalyticsSeries({
    view = 'daily',
    year,
    month,
    currency = 'INR',
    rows = [],
    mixedCurrencies = [],
}) {
    const bucketMap = new Map();

    if (view === 'daily') {
        const days = getDaysInMonth(year, month);
        const monthPadded = String(month).padStart(2, '0');
        for (let d = 1; d <= days; d += 1) {
            const key = `${year}-${monthPadded}-${String(d).padStart(2, '0')}`;
            bucketMap.set(key, createEmptyBucket(key, String(d)));
        }
    } else {
        for (let m = 1; m <= 12; m += 1) {
            const key = `${year}-${String(m).padStart(2, '0')}`;
            bucketMap.set(key, createEmptyBucket(key, MONTH_LABELS[m - 1]));
        }
    }

    for (const row of rows) {
        const bucket = bucketMap.get(row.bucketKey);
        if (!bucket) continue;
        const amount = Math.trunc(Number(row.baseAmount) || 0);
        if (amount <= 0) continue;

        bucket.totalBaseAmount += amount;
        if (row.source === 'personal') {
            bucket.personalBaseAmount += amount;
        } else {
            bucket.roomBaseAmount += amount;
        }
    }

    const series = Array.from(bucketMap.values());

    const sumBuckets = (items) => {
        let totalBaseAmount = 0;
        let personalBaseAmount = 0;
        let roomBaseAmount = 0;

        for (const b of items) {
            totalBaseAmount += b.totalBaseAmount;
            personalBaseAmount += b.personalBaseAmount;
            roomBaseAmount += b.roomBaseAmount;
        }

        return {
            year,
            month,
            currency,
            totalBaseAmount,
            personalBaseAmount,
            roomBaseAmount,
            mixedCurrencies,
        };
    };

    const summary =
        view === 'daily'
            ? sumBuckets(series)
            : sumBuckets(
                  series.filter(
                      (b) => b.key === `${year}-${String(month).padStart(2, '0')}`,
                  ),
              );

    const result = {
        view,
        year,
        month,
        summary,
        series,
    };

    if (view === 'monthly') {
        result.yearSummary = sumBuckets(series);
    }

    return result;
}
