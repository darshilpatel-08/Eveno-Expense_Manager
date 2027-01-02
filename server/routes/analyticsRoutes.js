import express from 'express';
import { getExpenseAnalytics } from '../controllers/analyticsController.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();

router.use(requireAuth);

router.get('/expenses', getExpenseAnalytics);

export default router;
