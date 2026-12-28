import express from 'express';
import {
    addExpense,
    deleteExpense,
    updateExpense,
} from '../controllers/expenseController.js';
import {
    addMember,
    createRoom,
    deactivateMember,
    getRoom,
    getRoomByInviteCode,
} from '../controllers/roomController.js';
import {
    createSettlement,
    getBalances,
    updateSettlement,
} from '../controllers/settlementController.js';

const router = express.Router();

// Rooms
router.post('/', createRoom);
// Declare /invite/:inviteCode BEFORE /:roomId so Express doesn't treat "invite" as a roomId
router.get('/invite/:inviteCode', getRoomByInviteCode);
router.get('/:roomId', getRoom);

// Members
router.post('/:roomId/members', addMember);
router.patch('/:roomId/members/:memberId/deactivate', deactivateMember);

// Expenses
router.post('/:roomId/expenses', addExpense);
router.patch('/:roomId/expenses/:expenseId', updateExpense);
router.delete('/:roomId/expenses/:expenseId', deleteExpense);

// Balances & Settlements
router.get('/:roomId/balances', getBalances);
router.post('/:roomId/settlements', createSettlement);
router.patch('/:roomId/settlements/:settlementId', updateSettlement);

export default router;
