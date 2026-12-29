import { RecurringPersonal } from '../models/RecurringPersonal.js';
import {
    normalizeUtcDate,
    runDueRecurringPersonal,
} from '../services/recurringRunner.js';
import { AppError } from '../utils/AppError.js';
import { CURRENCY_DECIMALS, normalizeCurrency, toMinorUnits } from '../utils/money.js';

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

export async function listRecurringPersonal(req, res) {
    const items = await RecurringPersonal.find({ userId: req.user._id }).sort({ createdAt: -1 });
    res.status(200).json({
        status: 'success',
        data: { recurringPersonal: items },
    });
}

export async function createRecurringPersonal(req, res) {
    const {
        type = 'expense',
        title,
        amount,
        currency = 'INR',
        category = 'Other',
        note = '',
        intervalValue = 1,
        intervalUnit = 'months',
        startDate,
        endDate = null,
    } = req.body || {};

    if (!['expense', 'income'].includes(type)) {
        throw new AppError('type must be either "expense" or "income"', 400);
    }
    if (!title || !String(title).trim()) {
        throw new AppError('Title is required', 400);
    }
    const normalizedCurrency = normalizeCurrency(currency);
    if (!Object.hasOwn(CURRENCY_DECIMALS, normalizedCurrency)) {
        throw new AppError(`Unsupported currency: ${normalizedCurrency}`, 400);
    }
    const baseAmount = toMinorUnits(amount, normalizedCurrency);
    if (!Number.isInteger(baseAmount) || baseAmount < 1) {
        throw new AppError('Amount must be greater than 0', 400);
    }

    const { intervalValue: iv, intervalUnit: iu } = parseInterval(intervalValue, intervalUnit);
    const normalizedStart = normalizeUtcDate(startDate || new Date());
    const normalizedEnd = endDate ? normalizeUtcDate(endDate) : null;
    if (normalizedEnd && normalizedEnd < normalizedStart) {
        throw new AppError('endDate cannot be before startDate', 400);
    }

    const rule = await RecurringPersonal.create({
        userId: req.user._id,
        type,
        title: String(title).trim(),
        currency: normalizedCurrency,
        baseAmount,
        category: String(category || 'Other').trim() || 'Other',
        note: String(note || '').trim(),
        intervalValue: iv,
        intervalUnit: iu,
        anchorDay: normalizedStart.getUTCDate(),
        startDate: normalizedStart,
        nextRunDate: normalizedStart,
        endDate: normalizedEnd,
        isActive: true,
    });

    const today = normalizeUtcDate(new Date());
    let runResult = { generatedCount: 0 };
    if (normalizedStart <= today) {
        runResult = await runDueRecurringPersonal({ userId: req.user._id });
    }

    const freshRule = await RecurringPersonal.findById(rule._id);

    res.status(201).json({
        status: 'success',
        data: {
            recurringPersonal: freshRule,
            generatedCount: runResult.generatedCount,
        },
    });
}

export async function updateRecurringPersonal(req, res) {
    const { recurringId } = req.params;
    const rule = await RecurringPersonal.findOne({
        _id: recurringId,
        userId: req.user._id,
    });
    if (!rule) {
        throw new AppError('Recurring entry not found', 404);
    }

    const {
        type,
        title,
        amount,
        currency,
        category,
        note,
        intervalValue,
        intervalUnit,
        endDate,
        isActive,
    } = req.body || {};

    if (type !== undefined) {
        if (!['expense', 'income'].includes(type)) {
            throw new AppError('type must be either "expense" or "income"', 400);
        }
        rule.type = type;
    }
    if (title !== undefined) {
        if (!String(title).trim()) throw new AppError('Title cannot be empty', 400);
        rule.title = String(title).trim();
    }
    if (currency !== undefined) {
        const normalizedCurrency = normalizeCurrency(currency);
        if (!Object.hasOwn(CURRENCY_DECIMALS, normalizedCurrency)) {
            throw new AppError(`Unsupported currency: ${normalizedCurrency}`, 400);
        }
        rule.currency = normalizedCurrency;
    }
    if (amount !== undefined) {
        const nextAmount = toMinorUnits(amount, rule.currency);
        if (!Number.isInteger(nextAmount) || nextAmount < 1) {
            throw new AppError('Amount must be greater than 0', 400);
        }
        rule.baseAmount = nextAmount;
    }
    if (category !== undefined) {
        rule.category = String(category || 'Other').trim() || 'Other';
    }
    if (note !== undefined) {
        rule.note = String(note || '').trim();
    }
    if (intervalValue !== undefined || intervalUnit !== undefined) {
        const parsed = parseInterval(
            intervalValue ?? rule.intervalValue,
            intervalUnit ?? rule.intervalUnit,
        );
        rule.intervalValue = parsed.intervalValue;
        rule.intervalUnit = parsed.intervalUnit;
    }
    if (endDate !== undefined) {
        rule.endDate = endDate ? normalizeUtcDate(endDate) : null;
    }
    if (isActive !== undefined) {
        rule.isActive = Boolean(isActive);
    }

    await rule.save();

    res.status(200).json({
        status: 'success',
        data: { recurringPersonal: rule },
    });
}

export async function deleteRecurringPersonal(req, res) {
    const { recurringId } = req.params;
    const deleted = await RecurringPersonal.findOneAndDelete({
        _id: recurringId,
        userId: req.user._id,
    });
    if (!deleted) {
        throw new AppError('Recurring entry not found', 404);
    }
    res.status(200).json({
        status: 'success',
        message: 'Recurring entry deleted',
        data: { id: deleted._id },
    });
}

export async function runDueForPersonal(req, res) {
    const result = await runDueRecurringPersonal({ userId: req.user._id });
    res.status(200).json({
        status: 'success',
        data: result,
    });
}
