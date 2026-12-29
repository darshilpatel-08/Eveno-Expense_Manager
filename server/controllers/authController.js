import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import {
    hashPassword,
    sanitizeUser,
    signToken,
    verifyPassword,
} from '../utils/auth.js';

export async function signup(req, res) {
    const { name, email, password, upiId = '' } = req.body || {};

    const cleanName = String(name || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();

    if (!cleanName) {
        throw new AppError('Full name is required', 400);
    }
    if (!cleanEmail || !cleanEmail.includes('@')) {
        throw new AppError('A valid email address is required', 400);
    }
    if (!password || String(password).length < 6) {
        throw new AppError('Password must be at least 6 characters', 400);
    }

    const existing = await User.findOne({ email: cleanEmail });
    if (existing) {
        throw new AppError('An account with this email already exists', 409);
    }

    const user = await User.create({
        name: cleanName,
        email: cleanEmail,
        passwordHash: hashPassword(password),
        provider: 'email',
        upiId: String(upiId || '').trim(),
    });

    const token = signToken(user._id);

    res.status(201).json({
        status: 'success',
        data: {
            token,
            user: sanitizeUser(user),
        },
    });
}

export async function login(req, res) {
    const { email, password } = req.body || {};
    const cleanEmail = String(email || '').trim().toLowerCase();

    if (!cleanEmail || !password) {
        throw new AppError('Email and password are required', 400);
    }

    const user = await User.findOne({ email: cleanEmail }).select('+passwordHash');
    if (!user) {
        throw new AppError('Invalid email or password', 401);
    }

    if (!user.passwordHash) {
        throw new AppError('This account uses Google Sign-In. Please continue with Google.', 401);
    }

    if (!verifyPassword(password, user.passwordHash)) {
        throw new AppError('Invalid email or password', 401);
    }

    const token = signToken(user._id);

    res.status(200).json({
        status: 'success',
        data: {
            token,
            user: sanitizeUser(user),
        },
    });
}

export async function googleAuth(req, res) {
    const { credential } = req.body || {};
    if (!credential || typeof credential !== 'string') {
        throw new AppError('Google ID token credential is required', 400);
    }

    const verifyRes = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`,
    );
    if (!verifyRes.ok) {
        throw new AppError('Failed to verify Google Sign-In token', 401);
    }

    const payload = await verifyRes.json();
    const expectedAud = process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID;
    if (expectedAud && payload.aud !== expectedAud) {
        throw new AppError('Google Sign-In token audience mismatch', 401);
    }

    const cleanEmail = String(payload.email || '').trim().toLowerCase();
    if (!cleanEmail || payload.email_verified !== 'true') {
        throw new AppError('Google account email is not verified', 401);
    }

    let user = await User.findOne({ email: cleanEmail });
    if (!user) {
        user = await User.create({
            name: String(payload.name || '').trim() || cleanEmail.split('@')[0],
            email: cleanEmail,
            provider: 'google',
            photoUrl: String(payload.picture || '').trim(),
        });
    } else if (payload.picture && !user.photoUrl) {
        user.photoUrl = String(payload.picture).trim();
        await user.save();
    }

    const token = signToken(user._id);

    res.status(200).json({
        status: 'success',
        data: {
            token,
            user: sanitizeUser(user),
        },
    });
}

export async function getMe(req, res) {
    res.status(200).json({
        status: 'success',
        data: {
            user: sanitizeUser(req.user),
        },
    });
}

export async function updateMe(req, res) {
    const { name, upiId, photoUrl } = req.body || {};
    const updates = {};

    if (name !== undefined) {
        if (!String(name).trim()) {
            throw new AppError('Name cannot be empty', 400);
        }
        updates.name = String(name).trim();
    }
    if (upiId !== undefined) {
        updates.upiId = String(upiId || '').trim();
    }
    if (photoUrl !== undefined) {
        updates.photoUrl = String(photoUrl || '').trim();
    }

    const user = await User.findByIdAndUpdate(req.user._id, updates, {
        new: true,
        runValidators: true,
    });

    res.status(200).json({
        status: 'success',
        data: {
            user: sanitizeUser(user),
        },
    });
}
