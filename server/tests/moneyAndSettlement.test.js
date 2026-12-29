import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    allocateLargestRemainder,
    formatMoney,
    fromMinorUnits,
    toMinorUnits,
} from '../utils/money.js';
import {
    MAX_DP_MEMBERS,
    computeBalances,
    simplifyDebts,
    simplifyDebtsOptimal,
} from '../utils/settlement.js';

function applyTransfers(balances, transfers) {
    const next = { ...balances };
    for (const t of transfers) {
        assert.notEqual(t.fromMemberId, t.toMemberId, 'No self-transfer allowed');
        assert.equal(Number.isSafeInteger(t.baseAmount) && t.baseAmount > 0, true, 'Transfer must be positive integer');
        next[t.fromMemberId] = (next[t.fromMemberId] ?? 0) + t.baseAmount;
        next[t.toMemberId] = (next[t.toMemberId] ?? 0) - t.baseAmount;
    }
    return next;
}

describe('money utilities & allocateLargestRemainder', () => {
    it('splits ₹100.00 (10000 paise) equally 3 ways as [3334, 3333, 3333]', () => {
        const total = toMinorUnits(100, 'INR');
        assert.equal(total, 10000);
        const parts = allocateLargestRemainder(total, [1, 1, 1]);
        assert.deepEqual(parts, [3334, 3333, 3333]);
        assert.equal(parts.reduce((a, b) => a + b, 0), total);
    });

    it('supports JPY 0-decimal currency', () => {
        assert.equal(toMinorUnits(1000, 'JPY'), 1000);
        assert.equal(fromMinorUnits(1000, 'JPY'), 1000);
        assert.equal(formatMoney(1000, 'JPY'), '¥1000');
    });
});

describe('simplifyDebtsOptimal (exact bitmask DP)', () => {
    it('beats greedy on [+1000, +900, -700, -600, -400, -200]: greedy 5 vs optimal 4', () => {
        const balances = {
            a: 1000,
            b: 900,
            c: -700,
            d: -600,
            e: -400,
            f: -200,
        };

        const greedy = simplifyDebts(balances);
        assert.equal(greedy.length, 5);

        const opt = simplifyDebtsOptimal(balances);
        assert.equal(opt.algorithm, 'exact-optimal');
        assert.equal(opt.transactionCount, 4);
        assert.equal(opt.greedyTransactionCount, 5);
        assert.equal(opt.transactionsSaved, 1);

        const settled = applyTransfers(balances, opt.transfers);
        for (const val of Object.values(settled)) {
            assert.equal(val, 0);
        }
    });

    it('handles exact opposite pairs + DP mix: 1 pair + 4 DP = 5 transfers', () => {
        const balances = {
            p1: 500,
            p2: -500,
            a: 1000,
            b: 900,
            c: -700,
            d: -600,
            e: -400,
            f: -200,
        };

        const opt = simplifyDebtsOptimal(balances);
        assert.equal(opt.algorithm, 'exact-optimal');
        assert.equal(opt.transactionCount, 5);

        const settled = applyTransfers(balances, opt.transfers);
        for (const val of Object.values(settled)) {
            assert.equal(val, 0);
        }
    });

    it('returns exact-pairs-only when all balances cancel in pairs', () => {
        const balances = { a: 500, b: -500, c: 200, d: -200, z: 0 };
        const opt = simplifyDebtsOptimal(balances);
        assert.equal(opt.algorithm, 'exact-pairs-only');
        assert.equal(opt.transactionCount, 2);
        const settled = applyTransfers(balances, opt.transfers);
        for (const val of Object.values(settled)) {
            assert.equal(val, 0);
        }
    });

    it('conserves exact zero balance and includes soft-deactivated members', () => {
        const members = [
            { _id: 'm1', name: 'Aarav', isActive: true },
            { _id: 'm2', name: 'Diya', isActive: true },
            { _id: 'm3', name: 'Kabir', isActive: false }, // soft-deactivated with non-zero balance
        ];
        const expenses = [
            {
                paidBy: 'm1',
                totalBaseAmount: 9000,
                splits: [
                    { memberId: 'm1', baseAmount: 3000 },
                    { memberId: 'm2', baseAmount: 3000 },
                    { memberId: 'm3', baseAmount: 3000 },
                ],
            },
        ];
        const settlements = [
            { fromMemberId: 'm2', toMemberId: 'm1', baseAmount: 1000, status: 'pending' },
        ];

        const balances = computeBalances(members, expenses, settlements);
        // Pending settlement excluded
        assert.equal(balances.m1, 6000);
        assert.equal(balances.m2, -3000);
        assert.equal(balances.m3, -3000);

        const opt = simplifyDebtsOptimal(balances);
        assert.equal(opt.transfers.some((t) => t.fromMemberId === 'm3'), true);
        const settled = applyTransfers(balances, opt.transfers);
        for (const val of Object.values(settled)) {
            assert.equal(val, 0);
        }
    });

    it('falls back cleanly to greedy when remaining non-zero members > MAX_DP_MEMBERS (18)', () => {
        const count = MAX_DP_MEMBERS + 2; // 20 non-zero balances
        const balances = {};
        let sum = 0;
        for (let i = 1; i < count; i += 1) {
            // Distinct negative amounts so no opposite pairs cancel
            const val = -i * 100;
            balances[`u${String(i).padStart(2, '0')}`] = val;
            sum += val;
        }
        balances.creditor = -sum;

        const opt = simplifyDebtsOptimal(balances);
        assert.equal(opt.algorithm, 'greedy-fallback');
        const settled = applyTransfers(balances, opt.transfers);
        for (const val of Object.values(settled)) {
            assert.equal(val, 0);
        }
    });

    it('throws an explicit validation error for non-zero sum or non-integer balance', () => {
        assert.throws(
            () => simplifyDebtsOptimal({ a: 100, b: -99 }),
            /sum to 0/i,
        );
        assert.throws(
            () => simplifyDebtsOptimal({ a: 10.5, b: -10.5 }),
            /safe integer/i,
        );
    });
});
