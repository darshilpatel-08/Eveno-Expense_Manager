import { PersonalExpense } from '../models/PersonalExpense.js';
import { AppError } from '../utils/AppError.js';
import { CURRENCY_DECIMALS, normalizeCurrency, toMinorUnits } from '../utils/money.js';

function parseAmount(amount, currency) {
    let minor;
    try {
        minor = toMinorUnits(amount, currency);
    } catch (err) {
        throw new AppError(err.message, 400);
    }
    if (!Number.isInteger(minor) || minor < 1) {
        throw new AppError('Amount must be greater than 0', 400);
    }
    return minor;
}

function normalizeCategory(category) {
    const clean = String(category || 'Other').trim();
    if (!clean) return 'Other';
    if (clean.length > 40) {
        throw new AppError('Category name must be 40 characters or less', 400);
    }
    return clean;
}

export async function listPersonalExpenses(req, res) {
    const items = await PersonalExpense.find({ userId: req.user._id }).sort({ date: -1, createdAt: -1 });
    res.status(200).json({
        status: 'success',
        data: { personalExpenses: items },
    });
}

export async function createPersonalExpense(req, res) {
    const {
        type = 'expense',
        title,
        amount,
        currency = 'INR',
        category = 'Other',
        date,
        note = '',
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

    const baseAmount = parseAmount(amount, normalizedCurrency);
    const parsedDate = date ? new Date(date) : new Date();
    if (Number.isNaN(parsedDate.getTime())) {
        throw new AppError('Invalid date', 400);
    }

    const item = await PersonalExpense.create({
        userId: req.user._id,
        type,
        title: String(title).trim(),
        currency: normalizedCurrency,
        baseAmount,
        category: normalizeCategory(category),
        date: parsedDate,
        note: String(note || '').trim(),
    });

    res.status(201).json({
        status: 'success',
        data: { personalExpense: item },
    });
}

export async function updatePersonalExpense(req, res) {
    const { id } = req.params;
    const { type, title, amount, currency, category, date, note } = req.body || {};

    const item = await PersonalExpense.findOne({ _id: id, userId: req.user._id });
    if (!item) {
        throw new AppError('Entry not found', 404);
    }

    if (type !== undefined) {
        if (!['expense', 'income'].includes(type)) {
            throw new AppError('type must be either "expense" or "income"', 400);
        }
        item.type = type;
    }

    if (title !== undefined) {
        if (!String(title).trim()) throw new AppError('Title cannot be empty', 400);
        item.title = String(title).trim();
    }

    if (currency !== undefined) {
        const normalizedCurrency = normalizeCurrency(currency);
        if (!Object.hasOwn(CURRENCY_DECIMALS, normalizedCurrency)) {
            throw new AppError(`Unsupported currency: ${normalizedCurrency}`, 400);
        }
        item.currency = normalizedCurrency;
    }

    if (amount !== undefined) {
        item.baseAmount = parseAmount(amount, item.currency);
    }

    if (category !== undefined) {
        item.category = normalizeCategory(category);
    }

    if (date !== undefined && date) {
        const parsedDate = new Date(date);
        if (Number.isNaN(parsedDate.getTime())) {
            throw new AppError('Invalid date', 400);
        }
        item.date = parsedDate;
    }

    if (note !== undefined) {
        item.note = String(note || '').trim();
    }

    await item.save();

    res.status(200).json({
        status: 'success',
        data: { personalExpense: item },
    });
}

export async function deletePersonalExpense(req, res) {
    const { id } = req.params;
    const deleted = await PersonalExpense.findOneAndDelete({ _id: id, userId: req.user._id });
    if (!deleted) {
        throw new AppError('Entry not found', 404);
    }

    res.status(200).json({
        status: 'success',
        message: 'Entry deleted',
        data: { id: deleted._id },
    });
}
