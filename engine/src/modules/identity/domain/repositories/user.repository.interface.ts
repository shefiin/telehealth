import { User, CreateUserData } from "../entities/user.entity";

export interface IUserRepository {
    findByEmail(email: string): Promise<User | null>;
    createWithCredentials(userData: CreateUserData, passwordHash: string): Promise<User>;
}           