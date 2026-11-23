export type UserRole = 'patient' | 'doctor' | 'admin';

export interface User {
    id: string;
    email: string;
    role: UserRole;
    firstName: string;
    lastName?: string | null;
    isEmailVerified: boolean;
    createdAt: Date;
    updatedAt: Date;
}

export interface CreateUserData {
    email: string;
    role: UserRole;
    firstName: string;
    lastName?: string;
}

export interface AuthRecord {
    user: User;
    hashedPassword: string;
    failedAttempts: number;
    lockedUntil: Date | null;
}
