import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: [true, 'Name is required'],
            trim: true,
        },
        email: {
            type: String,
            required: [true, 'Email is required'],
            unique: true,
            lowercase: true,
            trim: true,
            index: true,
        },
        passwordHash: {
            type: String,
            default: '',
            select: false,
        },
        provider: {
            type: String,
            enum: ['email', 'google'],
            default: 'email',
        },
        photoUrl: {
            type: String,
            trim: true,
            default: '',
        },
        upiId: {
            type: String,
            trim: true,
            default: '',
        },
    },
    { timestamps: true },
);

export const User = mongoose.model('User', userSchema);
