import mongoose from 'mongoose';
import { CURRENCY_DECIMALS } from '../utils/money.js';

const recurringBillSchema = new mongoose.Schema(
    {
        roomId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Room',
            required: [true, 'roomId is required'],
            index: true,
        },
        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: [true, 'createdBy is required'],
            index: true,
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
        splitType: {
            type: String,
            enum: ['equal', 'percentage', 'exact'],
            default: 'equal',
        },
        participantIds: {
            type: [mongoose.Schema.Types.ObjectId],
            default: [],
        },
        percentages: {
            type: [
                new mongoose.Schema(
                    {
                        memberId: { type: mongoose.Schema.Types.ObjectId, required: true },
                        percentage: { type: Number, required: true, min: 0, max: 100 },
                    },
                    { _id: false },
                ),
            ],
            default: [],
        },
        exactAmounts: {
            type: [
                new mongoose.Schema(
                    {
                        memberId: { type: mongoose.Schema.Types.ObjectId, required: true },
                        baseAmount: {
                            type: Number,
                            required: true,
                            validate: {
                                validator: (val) => Number.isInteger(val) && val >= 0,
                                message: 'Exact baseAmount must be a non-negative integer',
                            },
                        },
                    },
                    { _id: false },
                ),
            ],
            default: [],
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

recurringBillSchema.index({ isActive: 1, nextRunDate: 1 });

export const RecurringBill = mongoose.model('RecurringBill', recurringBillSchema);
