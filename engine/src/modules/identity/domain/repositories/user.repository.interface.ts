import { User, CreateUserData, AuthRecord } from '../entities/user.entity';

export interface RegisterUserParams {
    userData: CreateUserData;
    hashedPassword: string;
    hashedToken: string;
    rawToken: string;
    verificationExpiresAt: Date;
}

export interface CreateSessionParams {
    userId: string;
    hashedRefreshToken: string;
    expiresAt: Date;
    userAgent?: string;
    ipAddress?: string;
}

export interface RotateRefreshTokenParams {
    currentHashedToken: string;
    newHashedToken: string;
    newExpiresAt: Date;
}

export interface CreatePasswordResetParams {
    userId: string;
    email: string;
    firstName: string;
    hashedToken: string;
    rawToken: string;
    expiresAt: Date;
}

export interface ResetPasswordParams {
    hashedToken: string;
    newHashedPassword: string;
}

export interface CreateVerificationParams {
    userId: string;
    email: string;
    firstName: string;
    hashedToken: string;
    rawToken: string;
    expiresAt: Date;
}


export type RotateRefreshTokenResult =
    | {
        status: 'ROTATED';
        userId: string;
        email: string;
        role: User['role'];
        sessionId: string;
    }
    | {
        status: 'REUSE_DETECTED';
        userId: string;
        sessionId: string;
    }
    | {
        status: 'INVALID_OR_EXPIRED';
    };


export interface IUserRepository {
    findByEmail(email: string): Promise<User | null>;
    registerUser(params: RegisterUserParams): Promise<User>;
    verifyEmail(hashedToken: string): Promise<User | null>;
    findAuthByEmail(email: string): Promise<AuthRecord | null>;
    incrementFailedLoginAttempts(userId: string): Promise<void>;
    createSession(params: CreateSessionParams): Promise<string>;
    rotateRefreshToken(params: RotateRefreshTokenParams): Promise<RotateRefreshTokenResult>;
    revokeSession(sessionId: string, userId: string): Promise<void>;
    revokeAllSessions(userId: string): Promise<string[]>;
    createPasswordReset(params: CreatePasswordResetParams): Promise<void>;
    resetPassword(params: ResetPasswordParams): Promise<string | null>;
    createVerificationToken(params: CreateVerificationParams): Promise<void>;
}

