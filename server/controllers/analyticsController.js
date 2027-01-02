import { Expense } from '../models/Expense.js';
import { PersonalExpense } from '../models/PersonalExpense.js';
import { Room } from '../models/Room.js';
import { AppError } from '../utils/AppError.js';
import {
    buildAnalyticsSeries,
    getDatePartsInTz,
    isValidTimeZone,
} from '../utils/analytics.js';

export async function getExpenseAnalytics(req, res) {
    const rawTz = req.query?.tz ? String(req.query.tz).trim() : 'Asia/Kolkata';
    if (!isValidTimeZone(rawTz)) {
        throw new AppError(`Invalid IANA timezone: "${rawTz}"`, 400);
    }
    const tz = rawTz;
    const nowParts = getDatePartsInTz(new Date(), tz);

    const view = req.query?.view ? String(req.query.view).trim() : 'daily';
    if (!['daily', 'monthly'].includes(view)) {
        throw new AppError('view must be either "daily" or "monthly"', 400);
    }

    const year =
        req.query?.year !== undefined ? Number(req.query.year) : nowParts.year;
    if (!Number.isInteger(year) || year < 1970 || year > 2100) {
        throw new AppError('year must be a valid 4-digit integer', 400);
    }

    const month =
        req.query?.month !== undefined ? Number(req.query.month) : nowParts.month;
    if (!Number.isInteger(month) || month < 1 || month > 12) {
        throw new AppError('month must be an integer between 1 and 12', 400);
    }

    const dateFormat = view === 'daily' ? '%Y-%m-%d' : '%Y-%m';
    const targetPrefix =
        view === 'daily'
            ? `${year}-${String(month).padStart(2, '0')}-`
            : `${year}-`;

    const primaryCurrency = 'INR';
    const mixedSet = new Set();

    // 1. Personal expenses (strictly owned by req.user._id, excluding income)
    const personalAgg = await PersonalExpense.aggregate([
        {
            $match: {
                userId: req.user._id,
                type: { $ne: 'income' },
            },
        },
        {
            $project: {
                currency: { $ifNull: ['$currency', primaryCurrency] },
                baseAmount: 1,
                bucketKey: {
                    $dateToString: {
                        format: dateFormat,
                        date: { $ifNull: ['$date', '$createdAt'] },
                        timezone: tz,
                    },
                },
            },
        },
        {
            $match: {
                bucketKey: { $regex: `^${targetPrefix}` },
            },
        },
        {
            $group: {
                _id: {
                    bucketKey: '$bucketKey',
                    currency: '$currency',
                },
                baseAmount: { $sum: '$baseAmount' },
            },
        },
    ]);

    const rows = [];
    for (const doc of personalAgg) {
        const cur = String(doc._id.currency || primaryCurrency).toUpperCase();
        if (cur !== primaryCurrency) {
            mixedSet.add(cur);
            continue;
        }
        rows.push({
            bucketKey: doc._id.bucketKey,
            source: 'personal',
            baseAmount: doc.baseAmount,
        });
    }

    // 2. Room expenses (ONLY user's own split share in rooms they belong to)
    const userRooms = await Room.find({
        $or: [
            { createdBy: req.user._id },
            { 'members.userId': req.user._id },
        ],
    }).select('_id currency members');

    const myMemberIds = [];
    for (const room of userRooms) {
        for (const member of room.members || []) {
            if (member.userId && String(member.userId) === String(req.user._id)) {
                myMemberIds.push(member._id);
            }
        }
    }

    if (userRooms.length > 0 && myMemberIds.length > 0) {
        const roomIds = userRooms.map((r) => r._id);
        const roomAgg = await Expense.aggregate([
            {
                $match: {
                    roomId: { $in: roomIds },
                },
            },
            {
                $project: {
                    currency: { $ifNull: ['$currency', primaryCurrency] },
                    splits: 1,
                    bucketKey: {
                        $dateToString: {
                            format: dateFormat,
                            date: { $ifNull: ['$date', '$createdAt'] },
                            timezone: tz,
                        },
                    },
                },
            },
            {
                $match: {
                    bucketKey: { $regex: `^${targetPrefix}` },
                },
            },
            { $unwind: '$splits' },
            {
                $match: {
                    'splits.memberId': { $in: myMemberIds },
                },
            },
            {
                $group: {
                    _id: {
                        bucketKey: '$bucketKey',
                        currency: '$currency',
                    },
                    baseAmount: { $sum: '$splits.baseAmount' },
                },
            },
        ]);

        for (const doc of roomAgg) {
            const cur = String(doc._id.currency || primaryCurrency).toUpperCase();
            if (cur !== primaryCurrency) {
                mixedSet.add(cur);
                continue;
            }
            rows.push({
                bucketKey: doc._id.bucketKey,
                source: 'room',
                baseAmount: doc.baseAmount,
            });
        }
    }

    const payload = buildAnalyticsSeries({
        view,
        year,
        month,
        currency: primaryCurrency,
        rows,
        mixedCurrencies: Array.from(mixedSet).sort(),
    });

    res.status(200).json({
        status: 'success',
        data: {
            ...payload,
            tz,
        },
    });
}
