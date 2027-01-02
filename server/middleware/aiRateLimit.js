import { AppError } from '../utils/AppError.js';

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_PER_MINUTE = 8;
const MAX_PER_DAY = 25;

const minuteBuckets = new Map(); // userId -> timestamps[]
const dayBuckets = new Map(); // userId -> timestamps[]

function prune(list, windowMs, now) {
    const cutoff = now - windowMs;
    while (list.length > 0 && list[0] <= cutoff) {
        list.shift();
    }
    return list;
}

export function aiRateLimit(req, res, next) {
    const userId = String(req.user?._id || req.ip || 'anonymous');
    const now = Date.now();

    const minList = prune(minuteBuckets.get(userId) || [], MINUTE_MS, now);
    const dayList = prune(dayBuckets.get(userId) || [], DAY_MS, now);

    if (minList.length >= MAX_PER_MINUTE) {
        const retrySec = Math.max(1, Math.ceil((minList[0] + MINUTE_MS - now) / 1000));
        res.set('Retry-After', String(retrySec));
        const err = new AppError(
            `Rate limit hit—try again in ${retrySec}s or enter manually.`,
            429,
        );
        err.retryAfterSeconds = retrySec;
        return next(err);
    }

    if (dayList.length >= MAX_PER_DAY) {
        const retrySec = Math.max(1, Math.ceil((dayList[0] + DAY_MS - now) / 1000));
        res.set('Retry-After', String(retrySec));
        const err = new AppError(
            'Daily AI limit reached (25/day). Please categorize or enter expenses manually.',
            429,
        );
        err.retryAfterSeconds = retrySec;
        return next(err);
    }

    minList.push(now);
    dayList.push(now);
    minuteBuckets.set(userId, minList);
    dayBuckets.set(userId, dayList);

    return next();
}
