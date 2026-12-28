import { Expense } from '../models/Expense.js';
import { Room } from '../models/Room.js';
import { Settlement } from '../models/Settlement.js';
import { AppError } from '../utils/AppError.js';
import { formatMoney, fromMinorUnits, toMinorUnits } from '../utils/money.js';
import { computeBalances, simplifyDebts } from '../utils/settlement.js';

function buildWhatsappSummary(room, memberBalances, transfers) {
    const lines = [`Eveno Summary — ${room.name}`, ''];

    lines.push('Balances:');
    for (const entry of memberBalances) {
        const inactiveTag = entry.isActive ? '' : ' (Inactive)';
        const status =
            entry.netBaseAmount > 0
                ? `gets back ${entry.netAmount}`
                : entry.netBaseAmount < 0
                    ? `owes ${formatMoney(Math.abs(entry.netBaseAmount), room.currency)}`
                    : 'settled up';
        lines.push(`- ${entry.name}${inactiveTag}: ${status}`);
    }

    lines.push('');
    lines.push('Suggested Settlements:');
    if (transfers.length === 0) {
        lines.push('- Everyone is settled up!');
    } else {
        for (const t of transfers) {
            const upiSuffix = t.toUpiId ? ` (UPI: ${t.toUpiId})` : '';
            lines.push(`- ${t.fromName} pays ${t.toName} ${t.formattedAmount}${upiSuffix}`);
        }
    }

    return lines.join('\n');
}

export async function getBalances(req, res) {
    const { roomId } = req.params;

    const room = await Room.findById(roomId);
    if (!room) {
        throw new AppError('Room not found', 404);
    }

    const [expenses, settlements] = await Promise.all([
        Expense.find({ roomId: room._id }),
        Settlement.find({ roomId: room._id }),
    ]);

    const balanceMap = computeBalances(room.members, expenses, settlements);
    const memberById = new Map(room.members.map((m) => [String(m._id), m]));

    const memberBalances = Object.entries(balanceMap).map(([memberId, netBaseAmount]) => {
        const member = memberById.get(memberId);
        return {
            memberId,
            name: member?.name || 'Unknown Member',
            upiId: member?.upiId || '',
            isActive: member ? member.isActive : false,
            netBaseAmount,
            netAmount: formatMoney(netBaseAmount, room.currency),
        };
    });

    const netSum = memberBalances.reduce((acc, entry) => acc + entry.netBaseAmount, 0);
    const rawTransfers = simplifyDebts(balanceMap);

    const simplifiedSettlements = rawTransfers.map((transfer) => {
        const fromMember = memberById.get(transfer.fromMemberId);
        const toMember = memberById.get(transfer.toMemberId);
        return {
            fromMemberId: transfer.fromMemberId,
            fromName: fromMember?.name || 'Unknown Member',
            toMemberId: transfer.toMemberId,
            toName: toMember?.name || 'Unknown Member',
            toUpiId: toMember?.upiId || '',
            baseAmount: transfer.baseAmount,
            amount: fromMinorUnits(transfer.baseAmount, room.currency),
            formattedAmount: formatMoney(transfer.baseAmount, room.currency),
        };
    });

    const whatsappSummary = buildWhatsappSummary(room, memberBalances, simplifiedSettlements);

    res.status(200).json({
        status: 'success',
        data: {
            roomId: room._id,
            roomName: room.name,
            currency: room.currency,
            zeroSumCheck: netSum === 0,
            netSum,
            balances: memberBalances,
            settlements: simplifiedSettlements,
            whatsappSummary,
        },
    });
}

export async function createSettlement(req, res) {
    const { roomId } = req.params;
    const { fromMemberId, toMemberId, amount, status = 'completed', note = '' } = req.body || {};

    const room = await Room.findById(roomId);
    if (!room) {
        throw new AppError('Room not found', 404);
    }

    if (!fromMemberId || !toMemberId) {
        throw new AppError('fromMemberId and toMemberId are required', 400);
    }

    if (String(fromMemberId) === String(toMemberId)) {
        throw new AppError('Self-settlements are not allowed', 400);
    }

    const fromMember = room.members.id(fromMemberId);
    const toMember = room.members.id(toMemberId);

    if (!fromMember) {
        throw new AppError('fromMemberId does not belong to this room', 400);
    }
    if (!toMember) {
        throw new AppError('toMemberId does not belong to this room', 400);
    }

    let baseAmount;
    try {
        baseAmount = toMinorUnits(amount, room.currency);
    } catch (err) {
        throw new AppError(err.message, 400);
    }

    if (!Number.isInteger(baseAmount) || baseAmount < 1) {
        throw new AppError('Settlement amount must be greater than 0', 400);
    }

    const settlement = await Settlement.create({
        roomId: room._id,
        fromMemberId: fromMember._id,
        toMemberId: toMember._id,
        baseAmount,
        currency: room.currency,
        status,
        note: String(note || '').trim(),
    });

    res.status(201).json({
        status: 'success',
        data: { settlement },
    });
}

export async function updateSettlement(req, res) {
    const { roomId, settlementId } = req.params;
    const { status, note } = req.body || {};

    const settlement = await Settlement.findOne({ _id: settlementId, roomId });
    if (!settlement) {
        throw new AppError('Settlement not found in this room', 404);
    }

    if (status !== undefined) {
        if (!['pending', 'completed'].includes(status)) {
            throw new AppError('status must be either "pending" or "completed"', 400);
        }
        settlement.status = status;
    }

    if (note !== undefined) {
        settlement.note = String(note || '').trim();
    }

    await settlement.save();

    res.status(200).json({
        status: 'success',
        data: { settlement },
    });
}
