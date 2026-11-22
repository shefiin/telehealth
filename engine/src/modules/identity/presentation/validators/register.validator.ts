import { z } from 'zod';

export const registerSchema = z.object({
    email: z
        .string({ required_error: 'Email is required' })
        .email('Invalid email address')
        .toLowerCase()
        .trim(),
    password: z
        .string({ required_error: 'Password is required' })
        .min(8, 'Password must be at least 8 characters long'),
    firstName: z
        .string({ required_error: 'First name is required' })
        .min(1, 'First name cannot be empty')
        .trim(),
    lastName: z.string().trim().optional(),
    role: z.enum(['patient', 'doctor', 'admin'], {
        errorMap: () => ({ message: 'Role must be either patient, doctor, or admin' }),
    }),
});