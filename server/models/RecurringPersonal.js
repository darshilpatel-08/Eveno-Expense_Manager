import mongoose from 'mongoose';
import { CURRENCY_DECIMALS } from '../utils/money.js';

const recurringPersonalSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: [true, 'userId is required'],
            index: true,
        },
        type: {
            type: String,
            enum: ['expense', 'income'],
            default: 'expense',
        },
        title: {
            type: String,
            required: [true, 'Title is required'],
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
        baseAmount: {
            type: Number,
            required: [true, 'baseAmount is required'],
            validate: {
                validator: (val) => Number.isInteger(val) && val >= 1,
                message: 'baseAmount must be an integer >= 1 in minor units',
            },
        },
        category: {
            type: String,
            required: true,
            trim: true,
            default: 'Other',
        },
        note: {
            type: String,
            trim: true,
            default: '',
        },
        intervalValue: {
            type: Number,
            required: true,
            default: 1,
            validate: {
                validator: (val) => Number.isInteger(val) && val >= 1,
                message: 'intervalValue must be an integer >= 1',
            },
        },
        intervalUnit: {
            type: String,
            required: true,
            enum: ['days', 'weeks', 'months', 'years'],
            default: 'months',
        },
        anchorDay: {
            type: Number,
            required: true,
            min: 1,
            max: 31,
        },
        startDate: {
            type: Date,
            required: true,
        },
        nextRunDate: {
            type: Date,
            required: true,
            index: true,
        },
        endDate: {
            type: Date,
            default: null,
        },
        lastRunDate: {
            type: Date,
            default: null,
        },
        isActive: {
            type: Boolean,
            default: true,
            index: true,
        },
    },
    { timestamps: true },
);

recurringPersonalSchema.index({ isActive: 1, nextRunDate: 1 });

export const RecurringPersonal = mongoose.model('RecurringPersonal', recurringPersonalSchema);
