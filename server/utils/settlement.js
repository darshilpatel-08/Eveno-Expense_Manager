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
