import { Expense } from '../models/Expense.js';
import { PersonalExpense } from '../models/PersonalExpense.js';
import { Room } from '../models/Room.js';
import { isRoomMember } from '../middleware/auth.js';
import { parseStatementImages } from '../services/aiExpenseService.js';
import { AppError } from '../utils/AppError.js';
import { clampCategory } from '../utils/expenseCategories.js';
import { allocateLargestRemainder, toMinorUnits } from '../utils/money.js';
import { clampPaymentMode } from '../utils/paymentModes.js';

function safeDateIso(dateVal) {
    if (!dateVal) return '';
    try {
        const d = new Date(dateVal);
        if (Number.isNaN(d.getTime())) return '';
        return d.toISOString().slice(0, 10);
    } catch {
        return '';
    }
}

export function buildDuplicateFingerprint({ baseAmount, dateIso, merchant, title }) {
    const label = String(merchant ?? title ?? '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
    const safeAmt = Number.isFinite(Number(baseAmount)) ? Math.trunc(Number(baseAmount)) : 0;
    return `${safeAmt}|${String(dateIso ?? '').trim()}|${label}`;
}

export function isDuplicateTransaction(txn, existingRefs, existingFingerprints, currency = 'INR') {
    if (!txn || typeof txn !== 'object') return false;
    try {
        if (txn.referenceId && existingRefs.has(String(txn.referenceId ?? '').trim().toLowerCase())) {
            return true;
        }
        let minor = 0;
        try {
            minor = toMinorUnits(txn.amount, txn.currency || currency);
        } catch {
            return false;
        }
        const dateIso = safeDateIso(txn.date) || String(txn.date ?? '').trim();
        const fp = buildDuplicateFingerprint({
            baseAmount: minor,
            dateIso,
            merchant: txn.merchant,
            title: txn.title,
        });
        if (existingFingerprints.has(fp)) return true;

        // Also match by title if merchant differed
        if (txn.merchant && txn.title && String(txn.merchant).trim() !== String(txn.title).trim()) {
            const titleFp = buildDuplicateFingerprint({
                baseAmount: minor,
                dateIso,
                merchant: '',
                title: txn.title,
            });
            return existingFingerprints.has(titleFp);
        }
        return false;
    } catch {
        return false;
    }
}

async function loadUserDuplicateSets(userId) {
    const [personalDocs, userRooms] = await Promise.all([
        PersonalExpense.find({ userId }).select('externalRefId baseAmount date title'),
        Room.find({
            $or: [{ createdBy: userId }, { 'members.userId': userId }],
        }).select('_id'),
    ]);

    const roomIds = userRooms.map((r) => r._id);
    const roomExpenses =
        roomIds.length > 0
            ? await Expense.find({ roomId: { $in: roomIds } }).select(
                  'externalRefId totalBaseAmount date merchant title',
              )
            : [];

    const existingRefs = new Set();
    const existingFingerprints = new Set();

    const addDoc = (ref, minor, dateVal, merchant, title) => {
        if (ref !== null && ref !== undefined && String(ref).trim()) {
            existingRefs.add(String(ref).trim().toLowerCase());
        }
        const dateIso = safeDateIso(dateVal);
        if (merchant && String(merchant).trim()) {
            existingFingerprints.add(
                buildDuplicateFingerprint({ baseAmount: minor, dateIso, merchant, title: '' }),
            );
        }
        if (title && String(title).trim()) {
            existingFingerprints.add(
                buildDuplicateFingerprint({ baseAmount: minor, dateIso, merchant: '', title }),
            );
        }
    };

    for (const d of personalDocs) {
        addDoc(d.externalRefId, d.baseAmount, d.date, '', d.title);
    }
    for (const e of roomExpenses) {
        addDoc(e.externalRefId, e.totalBaseAmount, e.date, e.merchant, e.title);
    }

    return { existingRefs, existingFingerprints };
}

export function markDuplicatesSafely(transactions, existingRefs, existingFingerprints, currency = 'INR') {
    let duplicateCount = 0;
    const marked = transactions.map((txn) => {
        const isDup = isDuplicateTransaction(
            txn,
            existingRefs,
            existingFingerprints,
            currency,
        );
        if (isDup) duplicateCount += 1;
        return {
            ...txn,
            isPossibleDuplicate: isDup,
        };
    });
    return { transactions: marked, duplicateCount };
}

export function assertRoomAccessForLodge(room, userId) {
    if (!room) {
        throw new AppError('Room not found', 404);
    }
    if (!isRoomMember(room, userId)) {
        throw new AppError('Forbidden: you do not have access to this room.', 403);
    }
}

export async function parseStatement(req, res) {
    const files = Array.isArray(req.files) ? req.files : [];
    if (files.length === 0) {
        throw new AppError('Upload at least 1 screenshot (JPEG, PNG, or WebP).', 400);
    }

    let currency = String(req.body?.currency || 'INR').trim().toUpperCase();
    const tz = String(req.body?.tz || 'Asia/Kolkata').trim();
    const referenceDate = req.body?.referenceDate ? new Date(req.body.referenceDate) : new Date();

    if (req.body?.roomId) {
        const room = await Room.findById(req.body.roomId);
        assertRoomAccessForLodge(room, req.user._id);
        currency = room.currency || currency;
    }

    const draft = await parseStatementImages({
        buffers: files.map((f) => f.buffer),
        roomCurrency: currency,
        referenceDate,
        tz,
    });

    const warnings = [...(draft.warnings || [])];
    let transactions = draft.transactions;
    let duplicateCount = 0;

    // Duplicate detection must NEVER throw or hide valid extracted transactions
    try {
        const { existingRefs, existingFingerprints } = await loadUserDuplicateSets(req.user._id);
        const dupResult = markDuplicatesSafely(
            draft.transactions,
            existingRefs,
            existingFingerprints,
            currency,
        );
        transactions = dupResult.transactions;
        duplicateCount = dupResult.duplicateCount;
    } catch (dupErr) {
        if (process.env.NODE_ENV !== 'production') {
            console.warn('[lodge:duplicate-check-error]', dupErr?.message || dupErr);
        }
        warnings.push('Could not run duplicate check against existing records; please review rows manually.');
        transactions = draft.transactions.map((txn) => ({
            ...txn,
            isPossibleDuplicate: false,
        }));
    }

    if (process.env.NODE_ENV !== 'production') {
        console.log('[lodge:parse-summary]', {
            finalCount: transactions.length,
            duplicateCount,
            warningsCount: warnings.length,
            diagnostics: draft.diagnostics || null,
        });
    }

    res.status(200).json({
        status: 'success',
        data: {
            transactions,
            warnings,
            diagnostics: draft.diagnostics
                ? { ...draft.diagnostics, duplicateCount, finalCount: transactions.length }
                : { duplicateCount, finalCount: transactions.length },
        },
    });
}

export async function commitLodgedExpenses(req, res) {
    const { items } = req.body || {};
    if (!Array.isArray(items) || items.length === 0) {
        throw new AppError('items array must contain at least one transaction to lodge.', 400);
    }

    const headerIdempotency = req.get('Idempotency-Key')?.trim() || '';
    const { existingRefs, existingFingerprints } = await loadUserDuplicateSets(req.user._id);

    let createdCount = 0;
    let skippedCount = 0;
    const failedRows = [];
    const createdIds = [];

    for (let i = 0; i < items.length; i += 1) {
        const item = items[i] || {};
        const clientKey = String(item.clientKey || `${headerIdempotency}-${i}`).trim();

        try {
            const title = String(item.title || '').trim();
            if (!title) {
                throw new Error('Title is required');
            }

            const amountNum = Number(item.amount);
            if (!Number.isFinite(amountNum) || amountNum <= 0) {
                throw new Error('Amount must be greater than 0');
            }

            const targetType = item.targetType === 'room' ? 'room' : 'personal';
            const entryType = item.entryType === 'income' ? 'income' : 'expense';
            const currency = String(item.currency || 'INR').trim().toUpperCase();
            const paymentMode = clampPaymentMode(item.paymentMode, 'upi');
            const category = clampCategory(item.category);
            const dateVal = item.date ? new Date(item.date) : new Date();
            if (Number.isNaN(dateVal.getTime())) {
                throw new Error('Invalid date');
            }
            const dateIso = dateVal.toISOString().slice(0, 10);
            const externalRefId =
                typeof item.externalRefId === 'string' && item.externalRefId.trim()
                    ? item.externalRefId.trim()
                    : null;
            const merchant = String(item.merchant || '').trim();

            if (targetType === 'room') {
                if (entryType === 'income') {
                    throw new Error('Income entries can only be lodged into Personal.');
                }
                if (!item.roomId) {
                    throw new Error('roomId is required for room expenses.');
                }

                const room = await Room.findById(item.roomId);
                if (!room || !isRoomMember(room, req.user._id)) {
                    throw new Error('Forbidden: you do not have access to the selected room.');
                }

                const totalBaseAmount = toMinorUnits(amountNum, room.currency);
                if (!Number.isInteger(totalBaseAmount) || totalBaseAmount < 1) {
                    throw new Error('Amount must be greater than 0.');
                }

                // Idempotency replay check for room expense
                const idemKey = clientKey ? `lodge-${clientKey}` : undefined;
                if (idemKey) {
                    const replay = await Expense.findOne({ roomId: room._id, idempotencyKey: idemKey });
                    if (replay) {
                        skippedCount += 1;
                        continue;
                    }
                }

                // Resolve payer (default to logged-in user's member._id)
                const myMember = room.members.find(
                    (m) => m.userId && String(m.userId) === String(req.user._id),
                );
                const activeMembers = room.members.filter((m) => m.isActive);
                const paidBy = item.paidBy || (myMember ? myMember._id : activeMembers[0]?._id);
                if (!paidBy) {
                    throw new Error('No active payer found in this room.');
                }

                const participantIds =
                    Array.isArray(item.splitMemberIds) && item.splitMemberIds.length > 0
                        ? item.splitMemberIds
                        : activeMembers.map((m) => m._id);

                const shares = allocateLargestRemainder(
                    totalBaseAmount,
                    participantIds.map(() => 1),
                );
                const splits = participantIds.map((memberId, idx) => ({
                    memberId,
                    baseAmount: shares[idx],
                }));

                const expense = await Expense.create({
                    roomId: room._id,
                    title,
                    merchant,
                    category,
                    categorySource: 'ai-receipt',
                    paymentMode,
                    currency: room.currency,
                    totalBaseAmount,
                    paidBy,
                    date: dateVal,
                    splitType: 'equal',
                    splits,
                    externalRefId,
                    ...(idemKey ? { idempotencyKey: idemKey } : {}),
                });

                createdCount += 1;
                createdIds.push({ clientKey, targetType: 'room', roomId: room._id, id: expense._id });

                if (externalRefId) existingRefs.add(externalRefId.toLowerCase());
                existingFingerprints.add(
                    buildDuplicateFingerprint({ baseAmount: totalBaseAmount, dateIso, merchant, title }),
                );
            } else {
                const baseAmount = toMinorUnits(amountNum, currency);
                if (!Number.isInteger(baseAmount) || baseAmount < 1) {
                    throw new Error('Amount must be greater than 0.');
                }

                // Skip duplicate when same externalRefId or same clientKey match already exists
                if (externalRefId && existingRefs.has(externalRefId.toLowerCase())) {
                    skippedCount += 1;
                    continue;
                }

                const personal = await PersonalExpense.create({
                    userId: req.user._id,
                    type: entryType,
                    title,
                    currency,
                    baseAmount,
                    category: String(item.category || 'Other').trim() || 'Other',
                    paymentMode,
                    date: dateVal,
                    note: String(item.notes || merchant || '').trim(),
                    externalRefId,
                });

                createdCount += 1;
                createdIds.push({ clientKey, targetType: 'personal', id: personal._id });

                if (externalRefId) existingRefs.add(externalRefId.toLowerCase());
                existingFingerprints.add(
                    buildDuplicateFingerprint({ baseAmount, dateIso, merchant, title }),
                );
            }
        } catch (err) {
            failedRows.push({
                index: i,
                clientKey,
                title: item.title || '',
                error: err.message || 'Failed to lodge row',
            });
        }
    }

    res.status(200).json({
        status: 'success',
        data: {
            createdCount,
            skippedCount,
            failedRows,
            createdIds,
        },
    });
}
