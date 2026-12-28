import mongoose from 'mongoose';
import { CURRENCY_DECIMALS } from '../utils/money.js';

const settlementSchema = new mongoose.Schema(
    {
        roomId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Room',
            required: [true, 'roomId is required'],
            index: true,
        },
        fromMemberId: {
            type: mongoose.Schema.Types.ObjectId,
            required: [true, 'fromMemberId is required'],
        },
        toMemberId: {
            type: mongoose.Schema.Types.ObjectId,
            required: [true, 'toMemberId is required'],
        },
        baseAmount: {
            type: Number,
            required: [true, 'baseAmount is required'],
            validate: {
                validator: (val) => Number.isInteger(val) && val >= 1,
                message: 'baseAmount must be an integer >= 1 in minor units',
            },
        },
        currency: {
            type: String,
            required: true,
            default: 'INR',
            uppercase: true,
            trim: true,
            enum: {
                values: Object.keys(CURRENCY_DECIMALS),
                message: 'Unsupported currency: {VALUE}',
            },
        },
        status: {
            type: String,
            enum: ['pending', 'completed'],
            default: 'completed',
        },
        note: {
            type: String,
            trim: true,
            default: '',
        },
    },
    { timestamps: true },
);

settlementSchema.pre('validate', function () {
    if (
        this.fromMemberId &&
        this.toMemberId &&
        String(this.fromMemberId) === String(this.toMemberId)
    ) {
        this.invalidate('toMemberId', 'Self-settlements are not allowed (fromMemberId and toMemberId must differ)');
    }
});

export const Settlement = mongoose.model('Settlement', settlementSchema);
