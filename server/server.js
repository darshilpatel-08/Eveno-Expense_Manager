import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import { connectDB } from './config/db.js';
import analyticsRoutes from './routes/analyticsRoutes.js';
import authRoutes from './routes/authRoutes.js';
import lodgeRoutes from './routes/lodgeRoutes.js';
import personalExpenseRoutes from './routes/personalExpenseRoutes.js';
import roomRoutes from './routes/roomRoutes.js';
import { runDueRecurringBills, runDueRecurringPersonal } from './services/recurringRunner.js';
import { AppError } from './utils/AppError.js';

dotenv.config();

const normalizeOrigin = (value) => value.trim().replace(/\/+$/, '');
const defaultAllowedOrigins = [
    'http://localhost:5173',
    'http://localhost:3000',
    'https://eveno-expensemanager0.vercel.app',
    'https://eveno.darshilpatel.tech',
];
const configuredOrigins = (process.env.CORS_ORIGINS || '')
    .split(',')
    .map(normalizeOrigin)
    .filter(Boolean);
const allowedOrigins = new Set(
    [...defaultAllowedOrigins, ...configuredOrigins].map(normalizeOrigin),
);

process.on('uncaughtException', (err) => {
    console.error('UNCAUGHT EXCEPTION! Shutting down...', err.name, err.message);
    process.exit(1);
});

const app = express();
app.use(
    cors({
        origin(origin, callback) {
            if (!origin || allowedOrigins.has(normalizeOrigin(origin))) {
                callback(null, true);
                return;
            }

            callback(new AppError(`CORS: origin not allowed: ${origin}`, 403));
        },
    }),
);
app.use(express.json());

app.get('/', (_req, res) => {
    res.json({
        status: 'ok',
        app: 'Eveno API',
        version: 'v1',
        endpoints: {
            health: '/api/health',
            auth: '/api/auth',
            rooms: '/api/rooms',
            personalExpenses: '/api/personal-expenses',
            analytics: '/api/analytics/expenses',
        },
    });
});

app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', app: 'Eveno API' });
});

app.use('/api/auth', authRoutes);
app.use('/api/rooms', roomRoutes);
app.use('/api/personal-expenses', personalExpenseRoutes);
app.use('/api/expenses/lodge', lodgeRoutes);
app.use('/api/analytics', analyticsRoutes);

// 404 handler (compatible with Express 4 and 5)
app.use((req, _res, next) => {
    next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404));
});

// Global error-handling middleware
app.use((err, _req, res, _next) => {
    let statusCode = err.statusCode || 500;
    let message = err.message || 'Internal server error';
    let isOperational = Boolean(err.isOperational);

    if (statusCode >= 500) {
        console.error('Unhandled API error:', err);
    }

    // MongoDB duplicate key error
    if (err.code === 11000) {
        statusCode = 409;
        const fields = err.keyValue ? Object.keys(err.keyValue).join(', ') : 'resource';
        message = `Duplicate value for ${fields}. Resource already exists.`;
        isOperational = true;
    }

    // Mongoose validation error
    if (err.name === 'ValidationError') {
        statusCode = 400;
        const errors = Object.values(err.errors || {}).map((e) => e.message);
        message = errors.length > 0 ? errors.join('; ') : 'Validation failed';
        isOperational = true;
    }

    // Mongoose invalid ObjectId / CastError
    if (err.name === 'CastError') {
        statusCode = 400;
        message = `Invalid ${err.path}: ${err.value}`;
        isOperational = true;
    }

    // Malformed JSON request body
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
        statusCode = 400;
        message = 'Invalid JSON payload';
        isOperational = true;
    }

    // Multer file upload errors
    if (err.name === 'MulterError') {
        statusCode = 400;
        message =
            err.code === 'LIMIT_FILE_SIZE'
                ? 'Receipt image exceeds the 5 MB size limit.'
                : err.message || 'Invalid file upload.';
        isOperational = true;
    }

    // Propagate Retry-After header when present (e.g. Groq / AI rate limits)
    if (statusCode === 429 && err.retryAfterSeconds) {
        res.set('Retry-After', String(err.retryAfterSeconds));
    }

    const isProduction = process.env.NODE_ENV === 'production';
    const responseBody = {
        status: `${statusCode}`.startsWith('4') ? 'fail' : 'error',
        message: isProduction && !isOperational ? 'Something went wrong' : message,
    };

    if (err.retryAfterSeconds) {
        responseBody.retryAfterSeconds = err.retryAfterSeconds;
    }

    if (!isProduction) {
        responseBody.stack = err.stack;
    }

    res.status(statusCode).json(responseBody);
});

const PORT = process.env.PORT || 5000;
let server;

process.on('unhandledRejection', (err) => {
    console.error('UNHANDLED REJECTION! Shutting down...', err?.name, err?.message);
    if (server) {
        server.close(() => {
            process.exit(1);
        });
    } else {
        process.exit(1);
    }
});

connectDB()
    .then(async () => {
        try {
            const [billResult, personalResult] = await Promise.all([
                runDueRecurringBills(),
                runDueRecurringPersonal(),
            ]);
            if (billResult.generatedCount > 0 || personalResult.generatedCount > 0) {
                console.log(
                    `Recurring catch-up: generated ${billResult.generatedCount} room expenses, ${personalResult.generatedCount} personal entries`,
                );
            }
        } catch (err) {
            console.error('Recurring startup runner warning:', err.message);
        }

        const HOURLY_MS = 60 * 60 * 1000;
        const recurringTimer = setInterval(() => {
            Promise.all([runDueRecurringBills(), runDueRecurringPersonal()]).catch((err) => {
                console.error('Hourly recurring runner error:', err.message);
            });
        }, HOURLY_MS);
        recurringTimer.unref();

        server = app.listen(PORT, () => {
            console.log(`Eveno API running on http://localhost:${PORT}`);
        });
    })
    .catch((err) => {
        console.error('Failed to connect to MongoDB:', err.message);
        process.exit(1);
    });
