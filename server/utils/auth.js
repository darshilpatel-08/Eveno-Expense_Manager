import crypto from 'node:crypto';
import { AppError } from './AppError.js';

const TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

let cachedSecret = null;

function getJwtSecret() {
    if (process.env.JWT_SECRET && process.env.JWT_SECRET.trim()) {
        return process.env.JWT_SECRET.trim();
    }
    if (!cachedSecret) {
        if (process.env.NODE_ENV === 'production') {
            throw new Error('JWT_SECRET environment variable must be set in production');
        }
        console.warn('[auth] JWT_SECRET not set; using ephemeral in-memory dev secret (set JWT_SECRET in server/.env for persistent sessions).');
        cachedSecret = crypto.randomBytes(32).toString('hex');
    }
    return cachedSecret;
}

function base64UrlEncode(input) {
    return Buffer.from(input)
        .toString('base64')
        .replace(/=/g, '')
        .replace(/\+/g, '-')
        .replace(/\//g, '_');
}

function base64UrlDecode(str) {
    const base64 = str.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    return Buffer.from(padded, 'base64').toString('utf8');
}

export function hashPassword(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
    return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
    if (!storedHash || !storedHash.includes(':')) return false;
    const [salt, keyHex] = storedHash.split(':');
    if (!salt || !keyHex) return false;
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derivedBuf = crypto.scryptSync(String(password), salt, 64);
    if (keyBuf.length !== derivedBuf.length) return false;
    return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export function signToken(userId) {
    const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const now = Math.floor(Date.now() / 1000);
    const payload = base64UrlEncode(
        JSON.stringify({
            sub: String(userId),
            iat: now,
            exp: now + TOKEN_TTL_SECONDS,
        }),
    );
    const signingInput = `${header}.${payload}`;
    const signature = crypto
        .createHmac('sha256', getJwtSecret())
        .update(signingInput)
        .digest('base64')
        .replace(/=/g, '')
        .replace(/\+/g, '-')
        .replace(/\//g, '_');

    return `${signingInput}.${signature}`;
}

export function verifyToken(token) {
    if (!token || typeof token !== 'string') {
        throw new AppError('Authentication required. Please sign in.', 401);
    }

    const parts = token.split('.');
    if (parts.length !== 3) {
        throw new AppError('Invalid authentication token.', 401);
    }

    const [header, payload, signature] = parts;
    const signingInput = `${header}.${payload}`;
    const expectedSig = crypto
        .createHmac('sha256', getJwtSecret())
        .update(signingInput)
        .digest('base64')
        .replace(/=/g, '')
        .replace(/\+/g, '-')
        .replace(/\//g, '_');

    const sigBuf = Buffer.from(signature);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
        throw new AppError('Invalid authentication token.', 401);
    }

    let decoded;
    try {
        decoded = JSON.parse(base64UrlDecode(payload));
    } catch {
        throw new AppError('Malformed authentication token.', 401);
    }

    if (!decoded?.sub || !decoded?.exp) {
        throw new AppError('Invalid authentication token payload.', 401);
    }

    const now = Math.floor(Date.now() / 1000);
    if (decoded.exp < now) {
        throw new AppError('Your session has expired. Please sign in again.', 401);
    }

    return decoded;
}

export function sanitizeUser(user) {
    return {
        _id: user._id,
        name: user.name,
        email: user.email,
        provider: user.provider,
        photoUrl: user.photoUrl || '',
        upiId: user.upiId || '',
        createdAt: user.createdAt,
    };
}
