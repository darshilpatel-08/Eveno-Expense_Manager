import { Expense } from '../models/Expense.js';
import { Room } from '../models/Room.js';
import { AppError } from '../utils/AppError.js';
import { allocateLargestRemainder, toMinorUnits } from '../utils/money.js';

function getActiveMemberMap(room) {
    const map = new Map();
    for (const member of room.members) {
        map.set(String(member._id), member);
    }
    return map;
}

function assertActiveMember(memberMap, memberId, label) {
    const id = String(memberId || '').trim();
    if (!id) {
        throw new AppError(`${label} is required`, 400);
    }
    const member = memberMap.get(id);
    if (!member) {
        throw new AppError(`${label} (${id}) does not belong to this room`, 400);
    }
    if (!member.isActive) {
        throw new AppError(`${label} (${member.name}) is deactivated and cannot participate in new changes`, 400);
    }
    return member;
}

function buildSplits({ room, memberMap, splitType, totalBaseAmount, participantIds, splits }) {
    if (splitType === 'itemized') {
        throw new AppError('Itemized splits are planned for v2. Please use "equal" or "percentage" in v1.', 400);
    }

    if (splitType === 'equal') {
        let ids;
        if (Array.isArray(participantIds) && participantIds.length > 0) {
            ids = participantIds.map((id) => String(id).trim());
        } else if (Array.isArray(splits) && splits.length > 0) {
            ids = splits.map((s) => String(s.memberId || '').trim());
        } else {
            ids = room.members.filter((m) => m.isActive).map((m) => String(m._id));
        }

        if (ids.length === 0) {
            throw new AppError('At least one active participant is required', 400);
        }

        const uniqueIds = new Set(ids);
        if (uniqueIds.size !== ids.length) {
            throw new AppError('Duplicate participantIds are not allowed', 400);
        }

        for (const id of ids) {
            assertActiveMember(memberMap, id, 'Participant');
        }

        const amounts = allocateLargestRemainder(
            totalBaseAmount,
            ids.map(() => 1),
        );

        return ids.map((memberId, index) => ({
            memberId,
            baseAmount: amounts[index],
        }));
    }

    if (splitType === 'percentage') {
        if (!Array.isArray(splits) || splits.length === 0) {
            throw new AppError('splits array with memberId and percentage is required for percentage split', 400);
        }

        const seen = new Set();
        const percentages = [];
        const validated = [];

        for (const entry of splits) {
            const memberId = String(entry?.memberId || '').trim();
            assertActiveMember(memberMap, memberId, 'Participant');

            if (seen.has(memberId)) {
                throw new AppError('Duplicate memberId in splits is not allowed', 400);
            }
            seen.add(memberId);

            const pct = Number(entry?.percentage);
            if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
                throw new AppError(`Invalid percentage (${entry?.percentage}) for member ${memberId}`, 400);
            }
            percentages.push(pct);
            validated.push({ memberId, percentage: pct });
        }

        const pctSum = percentages.reduce((acc, val) => acc + val, 0);
        if (Math.abs(pctSum - 100) > 1e-6) {
            throw new AppError(`Percentages must sum to 100 (received ${pctSum})`, 400);
        }

        const amounts = allocateLargestRemainder(totalBaseAmount, percentages);

        return validated.map((entry, index) => ({
            memberId: entry.memberId,
            percentage: entry.percentage,
            baseAmount: amounts[index],
        }));
    }

    throw new AppError(`Invalid splitType "${splitType}". Allowed: equal, percentage`, 400);
}

function parseTotalMinor(amount, currency) {
    let minor;
    try {
        minor = toMinorUnits(amount, currency);
    } catch (err) {
        throw new AppError(err.message, 400);
    }
    if (!Number.isInteger(minor) || minor < 1) {
        throw new AppError('Expense amount must be greater than 0', 400);
    }
    return minor;
}

export async function addExpense(req, res) {
    const { roomId } = req.params;
    const {
        title,
        amount,
        paidBy,
        splitType = 'equal',
        participantIds,
        splits,
        receiptUrl = '',
        taxAmount = 0,
        tipAmount = 0,
        items = [],
    } = req.body || {};

    const room = await Room.findById(roomId);
    if (!room) {
        throw new AppError('Room not found', 404);
    }

    const rawIdempotencyKey = req.get('Idempotency-Key');
    const idempotencyKey = rawIdempotencyKey ? rawIdempotencyKey.trim() : undefined;

    if (idempotencyKey) {
        const existing = await Expense.findOne({ roomId: room._id, idempotencyKey });
        if (existing) {
            return res.status(200).json({
                status: 'success',
                idempotentReplay: true,
                data: { expense: existing },
            });
        }
    }

    if (!title || !String(title).trim()) {
        throw new AppError('Expense title is required', 400);
    }

    const memberMap = getActiveMemberMap(room);
    assertActiveMember(memberMap, paidBy, 'paidBy member');

    const totalBaseAmount = parseTotalMinor(amount, room.currency);
    const computedSplits = buildSplits({
        room,
        memberMap,
        splitType,
        totalBaseAmount,
        participantIds,
        splits,
    });

    const taxBaseAmount = taxAmount ? toMinorUnits(taxAmount, room.currency) : 0;
    const tipBaseAmount = tipAmount ? toMinorUnits(tipAmount, room.currency) : 0;

    const expensePayload = {
        roomId: room._id,
        title: String(title).trim(),
        currency: room.currency,
        totalBaseAmount,
        paidBy,
        splitType,
        splits: computedSplits,
        items: Array.isArray(items) ? items : [],
        taxBaseAmount,
        tipBaseAmount,
        receiptUrl: String(receiptUrl || '').trim(),
    };

    if (idempotencyKey) {
        expensePayload.idempotencyKey = idempotencyKey;
    }

    const expense = await Expense.create(expensePayload);

    res.status(201).json({
        status: 'success',
        data: { expense },
    });
}

export async function updateExpense(req, res) {
    const { roomId, expenseId } = req.params;
    const {
        title,
        amount,
        paidBy,
        splitType,
        participantIds,
        splits,
        summary,
        receiptUrl,
    } = req.body || {};

    const room = await Room.findById(roomId);
    if (!room) {
        throw new AppError('Room not found', 404);
    }

    const expense = await Expense.findOne({ _id: expenseId, roomId: room._id });
    if (!expense) {
        throw new AppError('Expense not found in this room', 404);
    }

    const memberMap = getActiveMemberMap(room);
    const previousTotalBaseAmount = expense.totalBaseAmount;
    const changes = [];

    if (title !== undefined) {
        if (!String(title).trim()) {
            throw new AppError('Expense title cannot be empty', 400);
        }
        if (String(title).trim() !== expense.title) {
            changes.push(`title changed to "${String(title).trim()}"`);
            expense.title = String(title).trim();
        }
    }

    if (receiptUrl !== undefined) {
        expense.receiptUrl = String(receiptUrl || '').trim();
    }

    if (paidBy !== undefined && String(paidBy) !== String(expense.paidBy)) {
        const payer = assertActiveMember(memberMap, paidBy, 'paidBy member');
        changes.push(`payer changed to ${payer.name}`);
        expense.paidBy = payer._id;
    }

    const nextTotalBaseAmount =
        amount !== undefined ? parseTotalMinor(amount, expense.currency) : expense.totalBaseAmount;
    if (nextTotalBaseAmount !== previousTotalBaseAmount) {
        changes.push(`amount updated from ${previousTotalBaseAmount} to ${nextTotalBaseAmount}`);
        expense.totalBaseAmount = nextTotalBaseAmount;
    }

    const nextSplitType = splitType ?? expense.splitType;
    const shouldRecalculate =
        amount !== undefined ||
        splitType !== undefined ||
        participantIds !== undefined ||
        splits !== undefined;

    if (shouldRecalculate) {
        let nextParticipantIds = participantIds;
        let nextSplitsInput = splits;

        if (nextSplitType === 'equal' && !nextParticipantIds && !nextSplitsInput) {
            nextParticipantIds = expense.splits.map((s) => String(s.memberId));
        }
        if (nextSplitType === 'percentage' && !nextSplitsInput) {
            nextSplitsInput = expense.splits.map((s) => ({
                memberId: String(s.memberId),
                percentage: s.percentage,
            }));
        }

        expense.splits = buildSplits({
            room,
            memberMap,
            splitType: nextSplitType,
            totalBaseAmount: nextTotalBaseAmount,
            participantIds: nextParticipantIds,
            splits: nextSplitsInput,
        });

        if (nextSplitType !== expense.splitType) {
            changes.push(`splitType changed to ${nextSplitType}`);
        } else {
            changes.push('splits recalculated');
        }
        expense.splitType = nextSplitType;
    }

    expense.editHistory.push({
        editedAt: new Date(),
        summary: summary ? String(summary).trim() : changes.join('; ') || 'Expense updated',
        previousTotalBaseAmount,
        newTotalBaseAmount: expense.totalBaseAmount,
    });

    await expense.save();

    res.status(200).json({
        status: 'success',
        data: { expense },
    });
}

export async function deleteExpense(req, res) {
    const { roomId, expenseId } = req.params;

    const expense = await Expense.findOneAndDelete({ _id: expenseId, roomId });
    if (!expense) {
        throw new AppError('Expense not found in this room', 404);
    }

    res.status(200).json({
        status: 'success',
        message: 'Expense deleted',
        data: { expenseId: expense._id },
    });
}
