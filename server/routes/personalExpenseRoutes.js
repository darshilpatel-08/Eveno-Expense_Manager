import express from 'express';
import {
    createPersonalExpense,
    deletePersonalExpense,
    listPersonalExpenses,
    updatePersonalExpense,
} from '../controllers/personalExpenseController.js';
import {
    createRecurringPersonal,
    deleteRecurringPersonal,
    listRecurringPersonal,
    runDueForPersonal,
    updateRecurringPersonal,
} from '../controllers/recurringPersonalController.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();

router.use(requireAuth);

// Recurring personal expenses & income (declare BEFORE /:id)
router.get('/recurring', listRecurringPersonal);
router.post('/recurring', createRecurringPersonal);
router.post('/recurring/run-due', runDueForPersonal);
router.patch('/recurring/:recurringId', updateRecurringPersonal);
router.delete('/recurring/:recurringId', deleteRecurringPersonal);

router.get('/', listPersonalExpenses);
router.post('/', createPersonalExpense);
router.patch('/:id', updatePersonalExpense);
router.delete('/:id', deletePersonalExpense);

export default router;
