import mongoose from 'mongoose';
import { CURRENCY_DECIMALS } from '../utils/money.js';

const splitSchema = new mongoose.Schema(
    {
        memberId: {
            type: mongoose.Schema.Types.ObjectId,
            required: [true, 'Split memberId is required'],
        },
        percentage: {
            type: Number,
            min: 0,
            max: 100,
        },
        baseAmount: {
            type: Number,
            required: [true, 'Split baseAmount is required'],
            validate: {
                validator: (val) => Number.isInteger(val) && val >= 0,
                message: 'Split baseAmount must be a non-negative integer in minor units',
            },
        },
    },
    { _id: false },
);

const expenseItemSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true,
        },
        baseAmount: {
            type: Number,
            required: true,
            validate: {
                validator: (val) => Number.isInteger(val) && val >= 0,
                message: 'Item baseAmount must be a non-negative integer in minor units',
            },
        },
        assignedMemberIds: {
            type: [mongoose.Schema.Types.ObjectId],
            default: [],
        },
    },
    { _id: true },
);

const editHistorySchema = new mongoose.Schema(
    {
        editedAt: {
            type: Date,
            default: Date.now,
        },
        summary: {
            type: String,
            required: true,
            trim: true,
        },
        previousTotalBaseAmount: {
            type: Number,
            required: true,
        },
        newTotalBaseAmount: {
            type: Number,
            required: true,
        },
    },
    { _id: false },
);

const expenseSchema = new mongoose.Schema(
    {
        roomId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Room',
            required: [true, 'roomId is required'],
            index: true,
        },
        title: {
            type: String,
            required: [true, 'Expense title is required'],
            trim: true,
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
        totalBaseAmount: {
            type: Number,
            required: [true, 'totalBaseAmount is required'],
            validate: {
                validator: (val) => Number.isInteger(val) && val >= 1,
                message: 'totalBaseAmount must be an integer >= 1 in minor units',
            },
        },
        paidBy: {
            type: mongoose.Schema.Types.ObjectId,
            required: [true, 'paidBy is required'],
        },
        date: {
            type: Date,
            default: Date.now,
        },
        splitType: {
            type: String,
            enum: ['equal', 'percentage', 'exact', 'itemized'],
            default: 'equal',
        },
        splits: {
            type: [splitSchema],
            default: [],
        },
        // v2-ready optional fields
        items: {
            type: [expenseItemSchema],
            default: [],
        },
        taxBaseAmount: {
            type: Number,
            default: 0,
            validate: {
                validator: (val) => Number.isInteger(val) && val >= 0,
                message: 'taxBaseAmount must be a non-negative integer',
            },
        },
        tipBaseAmount: {
            type: Number,
            default: 0,
            validate: {
                validator: (val) => Number.isInteger(val) && val >= 0,
                message: 'tipBaseAmount must be a non-negative integer',
            },
        },
        receiptUrl: {
            type: String,
            trim: true,
            default: '',
        },
        idempotencyKey: {
            type: String,
            trim: true,
        },
        recurringBillId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'RecurringBill',
        },
        billingPeriodKey: {
            type: String,
            trim: true,
        },
        editHistory: {
            type: [editHistorySchema],
            default: [],
        },
    },
    { timestamps: true },
);

expenseSchema.index(
    { roomId: 1, idempotencyKey: 1 },
    {
        unique: true,
        partialFilterExpression: { idempotencyKey: { $type: 'string' } },
    },
);

expenseSchema.index(
    { recurringBillId: 1, billingPeriodKey: 1 },
    {
        unique: true,
        partialFilterExpression: {
            recurringBillId: { $type: 'objectId' },
            billingPeriodKey: { $type: 'string' },
        },
    },
);

export const Expense = mongoose.model('Expense', expenseSchema);
