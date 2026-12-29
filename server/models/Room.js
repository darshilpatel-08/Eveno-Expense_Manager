import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { CURRENCY_DECIMALS } from '../utils/money.js';

const memberSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: [true, 'Member name is required'],
            trim: true,
        },
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            index: true,
            default: null,
        },
        email: {
            type: String,
            trim: true,
            lowercase: true,
            default: '',
        },
        upiId: {
            type: String,
            trim: true,
            default: '',
        },
        isActive: {
            type: Boolean,
            default: true,
        },
    },
    { _id: true },
);

const roomSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: [true, 'Room name is required'],
            trim: true,
        },
        currency: {
            type: String,
            default: 'INR',
            uppercase: true,
            trim: true,
            enum: {
                values: Object.keys(CURRENCY_DECIMALS),
                message: 'Unsupported currency: {VALUE}',
            },
        },
        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: [true, 'createdBy is required'],
            index: true,
        },
        inviteCode: {
            type: String,
            unique: true,
            index: true,
            default: () => crypto.randomBytes(6).toString('hex'),
        },
        members: {
            type: [memberSchema],
            validate: {
                validator: (list) => Array.isArray(list) && list.length >= 1,
                message: 'A room must have at least 1 member',
            },
        },
    },
    { timestamps: true },
);

export const Room = mongoose.model('Room', roomSchema);
