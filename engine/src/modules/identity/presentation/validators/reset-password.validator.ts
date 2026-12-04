import { z } from 'zod';

export const resetPasswordSchema = z.object({
    token: z.string().trim().min(1, 'Reset token is required'),
    newPassword: z
        .string({ required_error: 'New password is required' })
        .min(8, 'Password must be at least 8 characters long'),
});

