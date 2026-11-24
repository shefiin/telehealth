import { User, CreateUserData, AuthRecord } from '../entities/user.entity';

export interface RegisterUserParams {
    userData: CreateUserData;
    hashedPassword: string;
    hashedToken: string;
    rawToken: string;
    verificationExpiresAt: Date;
}


export interface IUserRepository {
    findByEmail(email: string): Promise<User | null>;
    registerUser(params: RegisterUserParams): Promise<User>;
    verifyEmail(hashedToken: string): Promise<User | null>;
    findAuthByEmail(email: string): Promise<AuthRecord | null>;
    incrementFailedLoginAttempts(userId: string): Promise<void>;
    createSession(userId: string, hashedRefreshToken: string, expiresAt: Date): Promise<void>;
}

