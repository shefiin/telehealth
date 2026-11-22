import { User, CreateUserData } from '../entities/user.entity';

export interface RegisterUserParams {
    userData: CreateUserData;
    passwordHash: string;
    verificationTokenHash: string;
    verificationExpiresAt: Date;
}


export interface IUserRepository {
    findByEmail(email: string): Promise<User | null>;
    registerUser(params: RegisterUserParams): Promise<User>;
    verifyEmail(tokenHash: string): Promise<User | null>;
}