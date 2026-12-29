import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    advanceNextRunDate,
    formatPeriodKey,
    normalizeUtcDate,
} from '../services/recurringRunner.js';

describe('recurringRunner date helpers', () => {
    it('clamps Jan 31 -> Feb 28 -> Mar 31 in non-leap year 2026', () => {
        const jan31 = normalizeUtcDate('2026-01-31');
        const feb28 = advanceNextRunDate(jan31, 1, 'months', 31);
        assert.equal(formatPeriodKey(feb28), '2026-02-28');

        const mar31 = advanceNextRunDate(feb28, 1, 'months', 31);
        assert.equal(formatPeriodKey(mar31), '2026-03-31');
    });

    it('handles leap year Feb 29 clamping for both monthly and yearly intervals', () => {
        const jan31Leap = normalizeUtcDate('2024-01-31');
        const feb29Leap = advanceNextRunDate(jan31Leap, 1, 'months', 31);
        assert.equal(formatPeriodKey(feb29Leap), '2024-02-29');

        const mar31Leap = advanceNextRunDate(feb29Leap, 1, 'months', 31);
        assert.equal(formatPeriodKey(mar31Leap), '2024-03-31');

        const nextYear = advanceNextRunDate('2024-02-29', 1, 'years', 29);
        assert.equal(formatPeriodKey(nextYear), '2025-02-28');

        const nextLeapYear = advanceNextRunDate(nextYear, 3, 'years', 29);
        assert.equal(formatPeriodKey(nextLeapYear), '2028-02-29');
    });

    it('advances custom every 10 days interval', () => {
        const d1 = advanceNextRunDate('2026-12-25', 10, 'days', 25);
        assert.equal(formatPeriodKey(d1), '2027-01-04');

        const d2 = advanceNextRunDate(d1, 10, 'days', 25);
        assert.equal(formatPeriodKey(d2), '2027-01-14');
    });

    it('advances custom every 2 weeks interval', () => {
        const d1 = advanceNextRunDate('2026-03-01', 2, 'weeks', 1);
        assert.equal(formatPeriodKey(d1), '2026-03-15');

        const d2 = advanceNextRunDate(d1, 2, 'weeks', 1);
        assert.equal(formatPeriodKey(d2), '2026-03-29');
    });

    it('formats UTC period keys consistently as YYYY-MM-DD', () => {
        assert.equal(formatPeriodKey('2026-05-07T23:59:59.999Z'), '2026-05-07');
        assert.equal(formatPeriodKey('2026-01-02'), '2026-01-02');
    });
});
