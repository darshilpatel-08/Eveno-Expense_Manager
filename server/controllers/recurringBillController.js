import { RecurringBill } from '../models/RecurringBill.js';
import { runDueRecurringBills, normalizeUtcDate } from '../services/recurringRunner.js';
import { AppError } from '../utils/AppError.js';
import { toMinorUnits } from '../utils/money.js';

const ALLOWED_UNITS = ['days', 'weeks', 'months', 'years'];

function parseInterval(intervalValue, intervalUnit) {
    const val = Number(intervalValue);
    if (!Number.isInteger(val) || val < 1) {
        throw new AppError('intervalValue must be an integer >= 1', 400);
    }
    if (!ALLOWED_UNITS.includes(intervalUnit)) {
        throw new AppError(`intervalUnit must be one of: ${ALLOWED_UNITS.join(', ')}`, 400);
    }
    return { intervalValue: val, intervalUnit };
}

function validateSplitInputs(room, { paidBy, splitType, participantIds, splits, totalBaseAmount }) {
    const memberMap = new Map(room.members.map((m) => [String(m._id), m]));

    const payer = memberMap.get(String(paidBy || ''));
    if (!payer) throw new AppError('paidBy member does not belong to this room', 400);
    if (!payer.isActive) throw new AppError(`paidBy member (${payer.name}) is deactivated`, 400);

    if (splitType === 'equal') {
        const ids =
            Array.isArray(participantIds) && participantIds.length > 0
                ? participantIds.map(String)
                : room.members.filter((m) => m.isActive).map((m) => String(m._id));
        if (new Set(ids).size !== ids.length) {
            throw new AppError('Duplicate participantIds are not allowed', 400);
        }
        for (const id of ids) {
            const m = memberMap.get(id);
            if (!m || !m.isActive) throw new AppError(`Invalid or inactive participant: ${id}`, 400);
        }
        return { participantIds: ids, percentages: [], exactAmounts: [] };
    }

    if (splitType === 'percentage') {
        if (!Array.isArray(splits) || splits.length === 0) {
            throw new AppError('splits with memberId and percentage are required', 400);
        }
        const seen = new Set();
        const percentages = [];
        let sum = 0;
        for (const entry of splits) {
            const id = String(entry?.memberId || '');
            const m = memberMap.get(id);
            if (!m || !m.isActive) throw new AppError(`Invalid or inactive participant: ${id}`, 400);
            if (seen.has(id)) throw new AppError('Duplicate memberId in splits', 400);
            seen.add(id);
            const pct = Number(entry?.percentage);
            if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
                throw new AppError(`Invalid percentage for member ${id}`, 400);
            }
            sum += pct;
            percentages.push({ memberId: id, percentage: pct });
        }
        if (Math.abs(sum - 100) > 1e-6) {
            throw new AppError(`Percentages must sum to 100 (received ${sum})`, 400);
        }
        return {
            participantIds: percentages.map((p) => p.memberId),
            percentages,
            exactAmounts: [],
        };
    }

    if (splitType === 'exact') {
        if (!Array.isArray(splits) || splits.length === 0) {
            throw new AppError('splits with memberId and amount are required', 400);
        }
        const seen = new Set();
        const exactAmounts = [];
        let sum = 0;
        for (const entry of splits) {
            const id = String(entry?.memberId || '');
            const m = memberMap.get(id);
            if (!m || !m.isActive) throw new AppError(`Invalid or inactive participant: ${id}`, 400);
            if (seen.has(id)) throw new AppError('Duplicate memberId in splits', 400);
            seen.add(id);
            const minor = toMinorUnits(entry?.amount, room.currency);
            if (!Number.isInteger(minor) || minor < 0) {
                throw new AppError(`Invalid exact amount for member ${id}`, 400);
            }
            sum += minor;
            exactAmounts.push({ memberId: id, baseAmount: minor });
        }
        if (sum !== totalBaseAmount) {
            throw new AppError(`Exact amounts must sum to ${totalBaseAmount} minor units (received ${sum})`, 400);
        }
        return {
            participantIds: exactAmounts.map((e) => e.memberId),
            percentages: [],
            exactAmounts,
        };
    }

    throw new AppError('splitType must be equal, percentage, or exact', 400);
}

export async function listRecurringBills(req, res) {
    const bills = await RecurringBill.find({ roomId: req.room._id }).sort({ createdAt: -1 });
    res.status(200).json({
        status: 'success',
        data: { recurringBills: bills },
    });
}

export async function createRecurringBill(req, res) {
    const room = req.room;
    const {
        title,
        amount,
        paidBy,
        splitType = 'equal',
        participantIds,
        splits,
        intervalValue = 1,
        intervalUnit = 'months',
        startDate,
        endDate = null,
    } = req.body || {};

    if (!title || !String(title).trim()) {
        throw new AppError('Title is required', 400);
    }

    const totalBaseAmount = toMinorUnits(amount, room.currency);
    if (!Number.isInteger(totalBaseAmount) || totalBaseAmount < 1) {
        throw new AppError('Amount must be greater than 0', 400);
    }

    const { intervalValue: iv, intervalUnit: iu } = parseInterval(intervalValue, intervalUnit);
    const normalizedStart = normalizeUtcDate(startDate || new Date());
    const normalizedEnd = endDate ? normalizeUtcDate(endDate) : null;
    if (normalizedEnd && normalizedEnd < normalizedStart) {
        throw new AppError('endDate cannot be before startDate', 400);
    }

    const splitData = validateSplitInputs(room, {
        paidBy,
        splitType,
        participantIds,
        splits,
        totalBaseAmount,
    });

    const bill = await RecurringBill.create({
        roomId: room._id,
        createdBy: req.user._id,
        title: String(title).trim(),
        currency: room.currency,
        totalBaseAmount,
        paidBy,
        splitType,
        participantIds: splitData.participantIds,
        percentages: splitData.percentages,
        exactAmounts: splitData.exactAmounts,
        intervalValue: iv,
        intervalUnit: iu,
        anchorDay: normalizedStart.getUTCDate(),
        startDate: normalizedStart,
        nextRunDate: normalizedStart,
        endDate: normalizedEnd,
        isActive: true,
    });

    const today = normalizeUtcDate(new Date());
    let runResult = { generatedCount: 0, skippedDuplicates: 0 };
    if (normalizedStart <= today) {
        runResult = await runDueRecurringBills({ roomId: room._id });
    }

    const freshBill = await RecurringBill.findById(bill._id);

    res.status(201).json({
        status: 'success',
        data: {
            recurringBill: freshBill,
            generatedCount: runResult.generatedCount,
        },
    });
}

export async function updateRecurringBill(req, res) {
    const room = req.room;
    const { recurringId } = req.params;
    const bill = await RecurringBill.findOne({ _id: recurringId, roomId: room._id });
    if (!bill) {
        throw new AppError('Recurring bill not found in this room', 404);
    }

    const {
        title,
        amount,
        paidBy,
        splitType,
        participantIds,
        splits,
        intervalValue,
        intervalUnit,
        endDate,
        isActive,
    } = req.body || {};

    if (title !== undefined) {
        if (!String(title).trim()) throw new AppError('Title cannot be empty', 400);
        bill.title = String(title).trim();
    }

    if (amount !== undefined) {
        const nextTotal = toMinorUnits(amount, room.currency);
        if (!Number.isInteger(nextTotal) || nextTotal < 1) {
            throw new AppError('Amount must be greater than 0', 400);
        }
        bill.totalBaseAmount = nextTotal;
    }

    if (intervalValue !== undefined || intervalUnit !== undefined) {
        const parsed = parseInterval(
            intervalValue ?? bill.intervalValue,
            intervalUnit ?? bill.intervalUnit,
        );
        bill.intervalValue = parsed.intervalValue;
        bill.intervalUnit = parsed.intervalUnit;
    }

    if (endDate !== undefined) {
        bill.endDate = endDate ? normalizeUtcDate(endDate) : null;
    }

    if (isActive !== undefined) {
        bill.isActive = Boolean(isActive);
    }

    if (
        paidBy !== undefined ||
        splitType !== undefined ||
        participantIds !== undefined ||
        splits !== undefined
    ) {
        const nextSplitType = splitType ?? bill.splitType;
        const splitData = validateSplitInputs(room, {
            paidBy: paidBy ?? bill.paidBy,
            splitType: nextSplitType,
            participantIds: participantIds ?? bill.participantIds,
            splits:
                splits ??
                (nextSplitType === 'percentage'
                    ? bill.percentages
                    : nextSplitType === 'exact'
                        ? bill.exactAmounts.map((e) => ({
                              memberId: e.memberId,
                              amount: e.baseAmount / (room.currency === 'JPY' ? 1 : 100),
                          }))
                        : undefined),
            totalBaseAmount: bill.totalBaseAmount,
        });
        bill.paidBy = paidBy ?? bill.paidBy;
        bill.splitType = nextSplitType;
        bill.participantIds = splitData.participantIds;
        bill.percentages = splitData.percentages;
        bill.exactAmounts = splitData.exactAmounts;
    }

    await bill.save();

    res.status(200).json({
        status: 'success',
        data: { recurringBill: bill },
    });
}

export async function deleteRecurringBill(req, res) {
    const { recurringId } = req.params;
    const deleted = await RecurringBill.findOneAndDelete({
        _id: recurringId,
        roomId: req.room._id,
    });
    if (!deleted) {
        throw new AppError('Recurring bill not found in this room', 404);
    }
    res.status(200).json({
        status: 'success',
        message: 'Recurring bill deleted',
        data: { id: deleted._id },
    });
}

export async function runDueForRoom(req, res) {
    const result = await runDueRecurringBills({ roomId: req.room._id });
    res.status(200).json({
        status: 'success',
        data: result,
    });
}
