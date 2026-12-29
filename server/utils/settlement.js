export const MAX_DP_MEMBERS = 18;

function toIdString(id) {
    if (id === null || id === undefined) return '';
    return String(id);
}

/**
 * Compute net integer balance (in minor units) per member.
 * Positive balance => others owe this member.
 * Negative balance => this member owes others.
 * Includes ALL members (active and soft-deactivated) so historical books stay balanced.
 * Includes ONLY settlements with status === 'completed'.
 */
export function computeBalances(members = [], expenses = [], settlements = []) {
    const balances = {};

    for (const member of members) {
        const id = toIdString(member._id ?? member.id);
        if (id) {
            balances[id] = 0;
        }
    }

    for (const expense of expenses) {
        const paidById = toIdString(expense.paidBy);
        const total = Number(expense.totalBaseAmount) || 0;
        if (paidById) {
            balances[paidById] = (balances[paidById] ?? 0) + total;
        }

        const splits = Array.isArray(expense.splits) ? expense.splits : [];
        for (const split of splits) {
            const memberId = toIdString(split.memberId);
            const share = Number(split.baseAmount) || 0;
            if (memberId) {
                balances[memberId] = (balances[memberId] ?? 0) - share;
            }
        }
    }

    for (const settlement of settlements) {
        if (settlement.status !== 'completed') continue;

        const fromId = toIdString(settlement.fromMemberId);
        const toId = toIdString(settlement.toMemberId);
        const amount = Number(settlement.baseAmount) || 0;

        if (fromId) {
            balances[fromId] = (balances[fromId] ?? 0) + amount;
        }
        if (toId) {
            balances[toId] = (balances[toId] ?? 0) - amount;
        }
    }

    return balances;
}

/**
 * Greedy creditor-debtor matching returning minimal transfers:
 * [{ fromMemberId, toMemberId, baseAmount }]
 */
export function simplifyDebts(balances = {}) {
    const creditors = [];
    const debtors = [];

    for (const [memberId, rawBalance] of Object.entries(balances)) {
        const amount = Math.trunc(Number(rawBalance) || 0);
        if (amount > 0) {
            creditors.push({ memberId, amount });
        } else if (amount < 0) {
            debtors.push({ memberId, amount: -amount });
        }
    }

    const byAmountDesc = (a, b) => {
        if (b.amount !== a.amount) return b.amount - a.amount;
        return a.memberId.localeCompare(b.memberId);
    };

    creditors.sort(byAmountDesc);
    debtors.sort(byAmountDesc);

    const transfers = [];
    let i = 0;
    let j = 0;

    while (i < debtors.length && j < creditors.length) {
        const debtor = debtors[i];
        const creditor = creditors[j];
        const transferAmount = Math.min(debtor.amount, creditor.amount);

        if (transferAmount > 0) {
            transfers.push({
                fromMemberId: debtor.memberId,
                toMemberId: creditor.memberId,
                baseAmount: transferAmount,
            });
        }

        debtor.amount -= transferAmount;
        creditor.amount -= transferAmount;

        if (debtor.amount === 0) i += 1;
        if (creditor.amount === 0) j += 1;
    }

    return transfers;
}

function validateSafeZeroSumBalances(balances) {
    let totalSum = 0;
    const nonZeroEntries = [];

    for (const [memberId, rawVal] of Object.entries(balances || {})) {
        if (!Number.isSafeInteger(rawVal)) {
            throw new Error(
                `Balance for member "${memberId}" must be a safe integer in minor units (received ${rawVal})`,
            );
        }
        totalSum += rawVal;
        if (rawVal !== 0) {
            nonZeroEntries.push({ memberId, balance: rawVal });
        }
    }

    if (totalSum !== 0) {
        throw new Error(
            `Balances must sum to 0 before debt simplification (received sum ${totalSum})`,
        );
    }

    nonZeroEntries.sort((a, b) => a.memberId.localeCompare(b.memberId));
    return nonZeroEntries;
}

/**
 * Optimal debt simplification minimizing total transaction count:
 * 1. Exact opposite-pair cancellation (+x with -x).
 * 2. Exact bitmask DP maximum zero-sum subset partition for n <= MAX_DP_MEMBERS (18).
 * 3. Clean greedy fallback for n > MAX_DP_MEMBERS.
 */
export function simplifyDebtsOptimal(balances = {}) {
    const nonZeroEntries = validateSafeZeroSumBalances(balances);
    const greedyTransfers = simplifyDebts(balances);
    const greedyTransactionCount = greedyTransfers.length;

    if (nonZeroEntries.length === 0) {
        return {
            transfers: [],
            algorithm: 'exact-pairs-only',
            transactionCount: 0,
            greedyTransactionCount,
            transactionsSaved: 0,
        };
    }

    // Step 1: Exact opposite-pair reduction
    const pairTransfers = [];
    const buckets = new Map(); // balance -> queue of memberIds

    for (const { memberId, balance } of nonZeroEntries) {
        const oppositeQueue = buckets.get(-balance);
        if (oppositeQueue && oppositeQueue.length > 0) {
            const partnerId = oppositeQueue.shift();
            if (oppositeQueue.length === 0) {
                buckets.delete(-balance);
            }
            const amount = Math.abs(balance);
            const fromMemberId = balance < 0 ? memberId : partnerId;
            const toMemberId = balance < 0 ? partnerId : memberId;
            pairTransfers.push({ fromMemberId, toMemberId, baseAmount: amount });
        } else {
            const queue = buckets.get(balance) || [];
            queue.push(memberId);
            buckets.set(balance, queue);
        }
    }

    const remaining = [];
    for (const [balance, queue] of buckets.entries()) {
        for (const memberId of queue) {
            remaining.push({ memberId, balance });
        }
    }
    remaining.sort((a, b) => a.memberId.localeCompare(b.memberId));

    const n = remaining.length;

    // Step 2: All balances canceled in exact pairs
    if (n === 0) {
        return {
            transfers: pairTransfers,
            algorithm: 'exact-pairs-only',
            transactionCount: pairTransfers.length,
            greedyTransactionCount,
            transactionsSaved: Math.max(0, greedyTransactionCount - pairTransfers.length),
        };
    }

    // Step 2b: Clean greedy fallback when n > MAX_DP_MEMBERS
    if (n > MAX_DP_MEMBERS) {
        const remMap = Object.fromEntries(remaining.map((r) => [r.memberId, r.balance]));
        const fallbackTransfers = simplifyDebts(remMap);
        const transfers = [...pairTransfers, ...fallbackTransfers];
        return {
            transfers,
            algorithm: 'greedy-fallback',
            transactionCount: transfers.length,
            greedyTransactionCount,
            transactionsSaved: Math.max(0, greedyTransactionCount - transfers.length),
        };
    }

    // Step 3: Exact Bitmask DP (n <= 18)
    const size = 1 << n;
    const sum = new Float64Array(size);
    const dp = new Int8Array(size);
    const parent = new Uint8Array(size);
    const bals = remaining.map((r) => r.balance);

    for (let mask = 1; mask < size; mask += 1) {
        const lsb = mask & -mask;
        const lsbIdx = 31 - Math.clz32(lsb);
        sum[mask] = sum[mask ^ lsb] + bals[lsbIdx];

        let best = -1;
        let bestIdx = lsbIdx;

        let rem = mask;
        while (rem !== 0) {
            const bit = rem & -rem;
            const idx = 31 - Math.clz32(bit);
            rem ^= bit;
            const candidate = dp[mask ^ bit];
            if (candidate > best) {
                best = candidate;
                bestIdx = idx;
            }
        }

        parent[mask] = bestIdx;
        dp[mask] = best + (sum[mask] === 0 ? 1 : 0);
    }

    // Reconstruct disjoint zero-sum subsets
    const groups = [];
    let currentGroup = [];
    let mask = size - 1;

    while (mask !== 0) {
        const idx = parent[mask];
        currentGroup.push(idx);
        mask ^= 1 << idx;
        if (sum[mask] === 0) {
            groups.push(currentGroup);
            currentGroup = [];
        }
    }

    // Verify partition integrity
    const seen = new Set();
    for (const group of groups) {
        let gSum = 0;
        for (const idx of group) {
            if (seen.has(idx)) {
                throw new Error('DP partition verification failed: duplicate member index');
            }
            seen.add(idx);
            gSum += bals[idx];
        }
        if (gSum !== 0) {
            throw new Error(`DP partition verification failed: group sum is ${gSum}, expected 0`);
        }
    }
    if (seen.size !== n) {
        throw new Error(`DP partition verification failed: covered ${seen.size} of ${n} members`);
    }

    // Settle each disjoint zero-sum group independently
    const dpTransfers = [];
    for (const group of groups) {
        const groupMap = {};
        for (const idx of group) {
            groupMap[remaining[idx].memberId] = remaining[idx].balance;
        }
        dpTransfers.push(...simplifyDebts(groupMap));
    }

    const transfers = [...pairTransfers, ...dpTransfers];
    return {
        transfers,
        algorithm: 'exact-optimal',
        transactionCount: transfers.length,
        greedyTransactionCount,
        transactionsSaved: Math.max(0, greedyTransactionCount - transfers.length),
    };
}
