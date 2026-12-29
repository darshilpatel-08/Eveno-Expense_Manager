import { Expense } from '../models/Expense.js';
import { PersonalExpense } from '../models/PersonalExpense.js';
import { RecurringBill } from '../models/RecurringBill.js';
import { RecurringPersonal } from '../models/RecurringPersonal.js';
import { Room } from '../models/Room.js';
import { allocateLargestRemainder } from '../utils/money.js';

export const MAX_CATCHUP_CYCLES = 36;

export function normalizeUtcDate(input) {
    if (typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.trim())) {
        const [y, m, d] = input.trim().split('-').map(Number);
        return new Date(Date.UTC(y, m - 1, d));
    }
    const d = new Date(input);
    if (Number.isNaN(d.getTime())) {
        throw new Error(`Invalid date: ${input}`);
    }
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

function daysInUtcMonth(year, monthIndex) {
    return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

export function formatPeriodKey(dateInput) {
    const d = normalizeUtcDate(dateInput);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

export function advanceNextRunDate(dateInput, intervalValue = 1, intervalUnit = 'months', anchorDay = null) {
    const base = normalizeUtcDate(dateInput);
    const step = Number(intervalValue);
    if (!Number.isInteger(step) || step < 1) {
        throw new Error('intervalValue must be an integer >= 1');
    }

    const year = base.getUTCFullYear();
    const month = base.getUTCMonth();
    const day = base.getUTCDate();
    const effectiveAnchor = anchorDay ?? day;

    if (intervalUnit === 'days') {
        return new Date(Date.UTC(year, month, day + step));
    }

    if (intervalUnit === 'weeks') {
        return new Date(Date.UTC(year, month, day + step * 7));
    }

    if (intervalUnit === 'months') {
        const totalMonths = year * 12 + month + step;
        const targetYear = Math.floor(totalMonths / 12);
        const targetMonth = ((totalMonths % 12) + 12) % 12;
        const maxDay = daysInUtcMonth(targetYear, targetMonth);
        const clampedDay = Math.min(effectiveAnchor, maxDay);
        return new Date(Date.UTC(targetYear, targetMonth, clampedDay));
    }

    if (intervalUnit === 'years') {
        const targetYear = year + step;
        const maxDay = daysInUtcMonth(targetYear, month);
        const clampedDay = Math.min(effectiveAnchor, maxDay);
        return new Date(Date.UTC(targetYear, month, clampedDay));
    }

    throw new Error(`Unsupported intervalUnit: ${intervalUnit}`);
}

function computeSplitsForRecurringBill(bill, room) {
    if (bill.splitType === 'percentage' && bill.percentages?.length > 0) {
        const weights = bill.percentages.map((p) => p.percentage);
        const shares = allocateLargestRemainder(bill.totalBaseAmount, weights);
        return bill.percentages.map((p, idx) => ({
            memberId: p.memberId,
            percentage: p.percentage,
            baseAmount: shares[idx],
        }));
    }

    if (bill.splitType === 'exact' && bill.exactAmounts?.length > 0) {
        return bill.exactAmounts.map((e) => ({
            memberId: e.memberId,
            baseAmount: e.baseAmount,
        }));
    }

    // Equal split fallback (use bill.participantIds or all active room members)
    const ids =
        bill.participantIds?.length > 0
            ? bill.participantIds
            : (room?.members || []).filter((m) => m.isActive).map((m) => m._id);

    if (ids.length === 0) return [];
    const shares = allocateLargestRemainder(
        bill.totalBaseAmount,
        ids.map(() => 1),
    );
    return ids.map((memberId, idx) => ({
        memberId,
        baseAmount: shares[idx],
    }));
}

export async function runDueRecurringBills({ roomId = null, now = new Date() } = {}) {
    const today = normalizeUtcDate(now);
    const query = {
        isActive: true,
        nextRunDate: { $lte: today },
    };
    if (roomId) {
        query.roomId = roomId;
    }

    const dueBills = await RecurringBill.find(query);
    let generatedCount = 0;
    let skippedDuplicates = 0;

    for (const bill of dueBills) {
        const room = await Room.findById(bill.roomId);
        if (!room) {
            bill.isActive = false;
            await bill.save();
            continue;
        }

        let cycles = 0;
        let currentRun = normalizeUtcDate(bill.nextRunDate);
        const cutoff = bill.endDate ? normalizeUtcDate(bill.endDate) : null;

        while (currentRun <= today && cycles < MAX_CATCHUP_CYCLES) {
            if (cutoff && currentRun > cutoff) {
                bill.isActive = false;
                break;
            }

            const periodKey = formatPeriodKey(currentRun);
            const splits = computeSplitsForRecurringBill(bill, room);

            try {
                await Expense.create({
                    roomId: bill.roomId,
                    title: bill.title,
                    currency: bill.currency,
                    totalBaseAmount: bill.totalBaseAmount,
                    paidBy: bill.paidBy,
                    date: currentRun,
                    splitType: bill.splitType,
                    splits,
                    recurringBillId: bill._id,
                    billingPeriodKey: periodKey,
                });
                generatedCount += 1;
            } catch (err) {
                if (err?.code === 11000) {
                    skippedDuplicates += 1;
                } else {
                    throw err;
                }
            }

            bill.lastRunDate = currentRun;
            currentRun = advanceNextRunDate(
                currentRun,
                bill.intervalValue,
                bill.intervalUnit,
                bill.anchorDay,
            );
            cycles += 1;

            if (cutoff && currentRun > cutoff) {
                bill.isActive = false;
                break;
            }
        }

        bill.nextRunDate = currentRun;
        await bill.save();
    }

    return {
        processedBills: dueBills.length,
        generatedCount,
        skippedDuplicates,
    };
}

export async function runDueRecurringPersonal({ userId = null, now = new Date() } = {}) {
    const today = normalizeUtcDate(now);
    const query = {
        isActive: true,
        nextRunDate: { $lte: today },
    };
    if (userId) {
        query.userId = userId;
    }

    const dueItems = await RecurringPersonal.find(query);
    let generatedCount = 0;
    let skippedDuplicates = 0;

    for (const rule of dueItems) {
        let cycles = 0;
        let currentRun = normalizeUtcDate(rule.nextRunDate);
        const cutoff = rule.endDate ? normalizeUtcDate(rule.endDate) : null;

        while (currentRun <= today && cycles < MAX_CATCHUP_CYCLES) {
            if (cutoff && currentRun > cutoff) {
                rule.isActive = false;
                break;
            }

            const periodKey = formatPeriodKey(currentRun);

            try {
                await PersonalExpense.create({
                    userId: rule.userId,
                    type: rule.type || 'expense',
                    title: rule.title,
                    currency: rule.currency,
                    baseAmount: rule.baseAmount,
                    category: rule.category,
                    date: currentRun,
                    note: rule.note || '',
                    recurringId: rule._id,
                    billingPeriodKey: periodKey,
                });
                generatedCount += 1;
            } catch (err) {
                if (err?.code === 11000) {
                    skippedDuplicates += 1;
                } else {
                    throw err;
                }
            }

            rule.lastRunDate = currentRun;
            currentRun = advanceNextRunDate(
                currentRun,
                rule.intervalValue,
                rule.intervalUnit,
                rule.anchorDay,
            );
            cycles += 1;

            if (cutoff && currentRun > cutoff) {
                rule.isActive = false;
                break;
            }
        }

        rule.nextRunDate = currentRun;
        await rule.save();
    }

    return {
        processedRules: dueItems.length,
        generatedCount,
        skippedDuplicates,
    };
}
