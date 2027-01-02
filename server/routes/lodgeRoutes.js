import express from 'express';
import multer from 'multer';
import {
    commitLodgedExpenses,
    parseStatement,
} from '../controllers/lodgeController.js';
import { aiRateLimit } from '../middleware/aiRateLimit.js';
import { requireAuth } from '../middleware/auth.js';
import { AppError } from '../utils/AppError.js';

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const uploadStatements = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 5 * 1024 * 1024, // 5 MB per file
        files: 3,
    },
    fileFilter: (_req, file, cb) => {
        if (!ALLOWED_IMAGE_MIMES.has(file.mimetype)) {
            return cb(new AppError('Only JPEG, PNG, and WebP images are allowed.', 400));
        }
        return cb(null, true);
    },
});

const router = express.Router();

router.use(requireAuth);

router.post(
    '/parse',
    aiRateLimit,
    uploadStatements.array('files', 3),
    parseStatement,
);

router.post('/commit', commitLodgedExpenses);

export default router;
