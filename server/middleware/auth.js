import { Room } from '../models/Room.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { verifyToken } from '../utils/auth.js';

export async function requireAuth(req, _res, next) {
    const authHeader = req.get('Authorization') || '';
    if (!authHeader.startsWith('Bearer ')) {
        return next(new AppError('Authentication required. Please sign in.', 401));
    }

    const token = authHeader.slice(7).trim();
    const decoded = verifyToken(token);

    const user = await User.findById(decoded.sub);
    if (!user) {
        return next(new AppError('User account no longer exists. Please sign in again.', 401));
    }

    req.user = user;
    return next();
}

export function isRoomMember(room, userId) {
    if (!room || !userId) return false;
    const uid = String(userId);
    if (room.createdBy && String(room.createdBy) === uid) {
        return true;
    }
    return (room.members || []).some(
        (member) => member.userId && String(member.userId) === uid,
    );
}

export async function requireRoomMember(req, _res, next) {
    const { roomId } = req.params;
    const room = await Room.findById(roomId);
    if (!room) {
        return next(new AppError('Room not found', 404));
    }

    if (!isRoomMember(room, req.user._id)) {
        return next(new AppError('Forbidden: you do not have access to this room.', 403));
    }

    req.room = room;
    return next();
}
