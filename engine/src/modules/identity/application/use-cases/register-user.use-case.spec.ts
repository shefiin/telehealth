import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert';
import { ConflictError } from '@core/errors/app-error';
import { User, CreateUserData } from '@modules/identity/domain/entities/user.entity';
import { IUserRepository, RegisterUserParams } from '@modules/identity/domain/repositories/user.repository.interface';
import { RegisterUserUseCase } from './register-user.use-case';


class InMemoryUserRepository implements IUserRepository {
    public users: User[] = [];

    async findByEmail(email: string): Promise<User | null> {
        const found = this.users.find((u) => u.email === email.toLowerCase());
        return found || null;
    }

    async registerUser({ userData }: RegisterUserParams): Promise<User> {
        const newUser: User = {
            id: 'mock-uuid-' + (this.users.length + 1),
            email: userData.email.toLowerCase(),
            role: userData.role,
            firstName: userData.firstName,
            lastName: userData.lastName,
            isEmailVerified: false,
            createdAt: new Date(),
            updatedAt: new Date(),
        };
        this.users.push(newUser);
        return newUser;
    }

    async verifyEmail(_tokenHash: string): Promise<User | null> {
        return null;
    }
}

describe('RegisterUserUseCase (Unit Tests)', () => {
    let mockRepo: InMemoryUserRepository;
    let useCase: RegisterUserUseCase;

    beforeEach(() => {
        mockRepo = new InMemoryUserRepository();
        useCase = new RegisterUserUseCase(mockRepo);
    });

    it('should successfully register a new user and return the profile without credentials', async () => {
        const result = await useCase.execute({
            email: 'doctor.sarah@telehealth.io',
            password: 'SecurePassword123!',
            firstName: 'Sarah',
            lastName: 'Connor',
            role: 'doctor',
        });

        assert.strictEqual(result.user.email, 'doctor.sarah@telehealth.io');
        assert.strictEqual(result.user.role, 'doctor');
        assert.strictEqual(result.user.firstName, 'Sarah');
        assert.strictEqual(result.user.isEmailVerified, false);
        assert.ok(result.user.id);
        assert.ok(result.verificationToken);
        assert.strictEqual(mockRepo.users.length, 1);
    });

    it('should throw ConflictError (409) if the email is already registered', async () => {
        await useCase.execute({
            email: 'doctor.sarah@telehealth.io',
            password: 'SecurePassword123!',
            firstName: 'Sarah',
            lastName: 'Connor',
            role: 'doctor',
        });

        await assert.rejects(
            async () => {
                await useCase.execute({
                    email: 'doctor.sarah@telehealth.io',
                    password: 'AnotherPassword456!',
                    firstName: 'Sarah',
                    lastName: 'Connor',
                    role: 'doctor',
                });
            },
            (err: any) => {
                assert.ok(err instanceof ConflictError);
                assert.strictEqual(err.statusCode, 409);
                assert.strictEqual(err.message, 'A user with this email address already exists');
                return true;
            }
        );
    });
});