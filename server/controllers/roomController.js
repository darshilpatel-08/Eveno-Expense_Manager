import { Expense } from '../models/Expense.js';
import { Room } from '../models/Room.js';
import { Settlement } from '../models/Settlement.js';
import { AppError } from '../utils/AppError.js';
import { CURRENCY_DECIMALS, normalizeCurrency } from '../utils/money.js';

export async function listRooms(req, res) {
    const rooms = await Room.find({
        $or: [
            { createdBy: req.user._id },
            { 'members.userId': req.user._id },
        ],
    }).sort({ createdAt: -1 });

    res.status(200).json({
        status: 'success',
        data: { rooms },
    });
}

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

    if (!Array.isArray(members) || members.length < 1) {
        throw new AppError('At least 1 member is required to create a room', 400);
    }

    // Never trust createdBy or userId from req.body — always derive from req.user._id
    const creatorEmail = String(req.user.email || '').trim().toLowerCase();
    const creatorName = String(req.user.name || '').trim().toLowerCase();
    let creatorLinked = false;

    const cleanedMembers = members.map((member, index) => {
        const memberName = typeof member === 'string' ? member : member?.name;
        const upiId = typeof member === 'object' && member?.upiId ? String(member.upiId).trim() : '';
        const email =
            typeof member === 'object' && member?.email
                ? String(member.email).trim().toLowerCase()
                : '';

        if (!memberName || !String(memberName).trim()) {
            throw new AppError(`Member at index ${index} must have a valid name`, 400);
        }

        const trimmedName = String(memberName).trim();
        let linkedUserId = null;

        if (!creatorLinked) {
            if (
                (email && email === creatorEmail) ||
                trimmedName.toLowerCase() === creatorName
            ) {
                linkedUserId = req.user._id;
                creatorLinked = true;
            }
        }

        return {
            name: trimmedName,
            userId: linkedUserId,
            email: linkedUserId ? creatorEmail : email,
            upiId,
            isActive: true,
        };
    });

    if (!creatorLinked) {
        cleanedMembers[0].userId = req.user._id;
        cleanedMembers[0].email = creatorEmail;
        if (!cleanedMembers[0].upiId && req.user.upiId) {
            cleanedMembers[0].upiId = req.user.upiId;
        }
    }

    const room = await Room.create({
        name: String(name).trim(),
        currency: normalizedCurrency,
        createdBy: req.user._id,
        members: cleanedMembers,
    });

    res.status(201).json({
        status: 'success',
        data: { room },
    });
}

export async function getRoom(req, res) {
    const room = req.room;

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

// Public invite preview — returns ONLY minimal non-sensitive metadata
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
                name: room.name,
                currency: room.currency,
                inviteCode: room.inviteCode,
                memberCount: room.members.length,
                activeMemberCount: room.members.filter((m) => m.isActive).length,
            },
        },
    });
}

// Authenticated join — attaches req.user._id into room.members[]
export async function joinRoomByInviteCode(req, res) {
    const { inviteCode } = req.params;

    const room = await Room.findOne({ inviteCode: String(inviteCode).trim() });
    if (!room) {
        throw new AppError('No room found for this invite code', 404);
    }

    const uid = String(req.user._id);
    const userEmail = String(req.user.email || '').trim().toLowerCase();

    const alreadyLinked =
        (room.createdBy && String(room.createdBy) === uid) ||
        room.members.some((m) => m.userId && String(m.userId) === uid);

    if (alreadyLinked) {
        return res.status(200).json({
            status: 'success',
            alreadyMember: true,
            data: { room },
        });
    }

    // If an unlinked member subdocument matches the authenticated user's verified email, attach userId
    const emailMatch = room.members.find(
        (m) => !m.userId && m.email && m.email.toLowerCase() === userEmail,
    );

    if (emailMatch) {
        emailMatch.userId = req.user._id;
        if (!emailMatch.upiId && req.user.upiId) {
            emailMatch.upiId = req.user.upiId;
        }
    } else {
        room.members.push({
            name: req.user.name,
            userId: req.user._id,
            email: userEmail,
            upiId: req.user.upiId || '',
            isActive: true,
        });
    }

    await room.save();

    res.status(200).json({
        status: 'success',
        alreadyMember: false,
        data: { room },
    });
}

export async function addMember(req, res) {
    const room = req.room;
    const { name, upiId = '', email = '' } = req.body || {};

    if (!name || !String(name).trim()) {
        throw new AppError('Member name is required', 400);
    }

    // Never trust userId from req.body — leave null until that user joins via invite link
    room.members.push({
        name: String(name).trim(),
        userId: null,
        email: String(email || '').trim().toLowerCase(),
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
    const room = req.room;
    const { memberId } = req.params;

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
