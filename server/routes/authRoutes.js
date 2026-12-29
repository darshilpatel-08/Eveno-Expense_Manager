import express from 'express';
import {
    getMe,
    googleAuth,
    login,
    signup,
    updateMe,
} from '../controllers/authController.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();

router.post('/signup', signup);
router.post('/login', login);
router.post('/google', googleAuth);

router.get('/me', requireAuth, getMe);
router.patch('/me', requireAuth, updateMe);

export default router;
