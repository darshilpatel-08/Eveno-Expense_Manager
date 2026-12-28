import mongoose from 'mongoose';

export async function connectDB() {
    const uri = process.env.MONGODB_URI;
    if (!uri) {
        throw new Error('Missing MONGODB_URI in environment variables');
    }

    mongoose.connection.on('error', (err) => {
        console.error('MongoDB runtime error:', err.message);
    });

    const conn = await mongoose.connect(uri);
    console.log(`MongoDB connected: ${conn.connection.host}`);
}