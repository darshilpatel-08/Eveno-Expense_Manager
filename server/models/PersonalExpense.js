import mongoose from 'mongoose';
import { CURRENCY_DECIMALS } from '../utils/money.js';

const personalExpenseSchema = new mongoose.Schema(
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
        date: {
            type: Date,
            default: Date.now,
        },
        note: {
            type: String,
            trim: true,
            default: '',
        },
        recurringId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'RecurringPersonal',
        },
        billingPeriodKey: {
            type: String,
            trim: true,
        },
    },
    { timestamps: true },
);

personalExpenseSchema.index({ userId: 1, date: -1 });
personalExpenseSchema.index(
    { recurringId: 1, billingPeriodKey: 1 },
    {
        unique: true,
        partialFilterExpression: {
            recurringId: { $type: 'objectId' },
            billingPeriodKey: { $type: 'string' },
        },
    },
);

export const PersonalExpense = mongoose.model('PersonalExpense', personalExpenseSchema);
