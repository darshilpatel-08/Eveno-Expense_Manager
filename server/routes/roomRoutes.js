import express from 'express';
import {
    addExpense,
    deleteExpense,
    updateExpense,
} from '../controllers/expenseController.js';
import {
    createRecurringBill,
    deleteRecurringBill,
    listRecurringBills,
    runDueForRoom,
    updateRecurringBill,
} from '../controllers/recurringBillController.js';
import {
    addMember,
    createRoom,
    deactivateMember,
    getRoom,
    getRoomByInviteCode,
    joinRoomByInviteCode,
    listRooms,
} from '../controllers/roomController.js';
import {
    createSettlement,
    getBalances,
    updateSettlement,
} from '../controllers/settlementController.js';
import { requireAuth, requireRoomMember } from '../middleware/auth.js';

const router = express.Router();

// Public invite preview — returns ONLY minimal metadata (name, currency, memberCount)
// Declare /invite/:inviteCode BEFORE /:roomId so Express doesn't treat "invite" as a roomId
router.get('/invite/:inviteCode', getRoomByInviteCode);

// All remaining room, member, expense, balance, and settlement routes require auth
router.use(requireAuth);

// Rooms scoped to current user (createdBy or members.userId)
router.get('/', listRooms);
router.post('/', createRoom);

// Authenticated join attaches req.user._id into room.members[]
router.post('/invite/:inviteCode/join', joinRoomByInviteCode);

// Every :roomId route enforces membership (returns 403 for non-members)
router.get('/:roomId', requireRoomMember, getRoom);

// Members
router.post('/:roomId/members', requireRoomMember, addMember);
router.patch('/:roomId/members/:memberId/deactivate', requireRoomMember, deactivateMember);

// Expenses
router.post('/:roomId/expenses', requireRoomMember, addExpense);
router.patch('/:roomId/expenses/:expenseId', requireRoomMember, updateExpense);
router.delete('/:roomId/expenses/:expenseId', requireRoomMember, deleteExpense);

// Balances & Settlements
router.get('/:roomId/balances', requireRoomMember, getBalances);
router.post('/:roomId/settlements', requireRoomMember, createSettlement);
router.patch('/:roomId/settlements/:settlementId', requireRoomMember, updateSettlement);

// Recurring bills
router.get('/:roomId/recurring', requireRoomMember, listRecurringBills);
router.post('/:roomId/recurring', requireRoomMember, createRecurringBill);
router.post('/:roomId/recurring/run-due', requireRoomMember, runDueForRoom);
router.patch('/:roomId/recurring/:recurringId', requireRoomMember, updateRecurringBill);
router.delete('/:roomId/recurring/:recurringId', requireRoomMember, deleteRecurringBill);

export default router;
