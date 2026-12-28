import { Expense } from '../models/Expense.js';
import { Room } from '../models/Room.js';
import { Settlement } from '../models/Settlement.js';
import { AppError } from '../utils/AppError.js';
import { CURRENCY_DECIMALS, normalizeCurrency } from '../utils/money.js';

export async function createRoom(req, res) {
    const { name, currency = 'INR', members } = req.body || {};

    if (!name || !String(name).trim()) {
        throw new AppError('Room name is required', 400);
    }

    const normalizedCurrency = normalizeCurrency(currency);
    if (!Object.hasOwn(CURRENCY_DECIMALS, normalizedCurrency)) {
        throw new AppError(
            `Unsupported currency "${normalizedCurrency}". Allowed: ${Object.keys(CURRENCY_DECIMALS).join(', ')}`,
            400,
        );
    }

    if (!Array.isArray(members) || members.length < 2) {
        throw new AppError('At least 2 members are required to create a room', 400);
    }

    const cleanedMembers = members.map((member, index) => {
        const memberName = typeof member === 'string' ? member : member?.name;
        const upiId = typeof member === 'object' && member?.upiId ? String(member.upiId).trim() : '';
        if (!memberName || !String(memberName).trim()) {
            throw new AppError(`Member at index ${index} must have a valid name`, 400);
        }
        return {
            name: String(memberName).trim(),
            upiId,
            isActive: true,
        };
    });

    const room = await Room.create({
        name: String(name).trim(),
        currency: normalizedCurrency,
        members: cleanedMembers,
    });

    res.status(201).json({
        status: 'success',
        data: { room },
    });
}

export async function getRoom(req, res) {
    const { roomId } = req.params;

    const room = await Room.findById(roomId);
    if (!room) {
        throw new AppError('Room not found', 404);
    }

    const [expenses, settlements] = await Promise.all([
        Expense.find({ roomId: room._id }).sort({ createdAt: -1 }),
        Settlement.find({ roomId: room._id }).sort({ createdAt: -1 }).limit(50),
    ]);

    res.status(200).json({
        status: 'success',
        data: {
            room,
            expenses,
            settlements,
        },
    });
}

export async function getRoomByInviteCode(req, res) {
    const { inviteCode } = req.params;

    const room = await Room.findOne({ inviteCode: String(inviteCode).trim() });
    if (!room) {
        throw new AppError('No room found for this invite code', 404);
    }

    res.status(200).json({
        status: 'success',
        data: {
            room: {
                _id: room._id,
                name: room.name,
                currency: room.currency,
                inviteCode: room.inviteCode,
                memberCount: room.members.length,
                activeMemberCount: room.members.filter((m) => m.isActive).length,
                members: room.members,
                createdAt: room.createdAt,
            },
        },
    });
}

export async function addMember(req, res) {
    const { roomId } = req.params;
    const { name, upiId = '' } = req.body || {};

    if (!name || !String(name).trim()) {
        throw new AppError('Member name is required', 400);
    }

    const room = await Room.findById(roomId);
    if (!room) {
        throw new AppError('Room not found', 404);
    }

    room.members.push({
        name: String(name).trim(),
        upiId: String(upiId || '').trim(),
        isActive: true,
    });
    await room.save();

    const addedMember = room.members[room.members.length - 1];

    res.status(201).json({
        status: 'success',
        data: {
            member: addedMember,
            room,
        },
    });
}

export async function deactivateMember(req, res) {
    const { roomId, memberId } = req.params;

    const room = await Room.findById(roomId);
    if (!room) {
        throw new AppError('Room not found', 404);
    }

    const member = room.members.id(memberId);
    if (!member) {
        throw new AppError('Member not found in this room', 404);
    }

    if (!member.isActive) {
        return res.status(200).json({
            status: 'success',
            message: 'Member is already deactivated',
            data: { member, room },
        });
    }

    member.isActive = false;
    await room.save();

    res.status(200).json({
        status: 'success',
        data: { member, room },
    });
}
