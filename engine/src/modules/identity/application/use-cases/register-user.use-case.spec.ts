import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert';
import { ConflictError } from '@core/errors/app-error';
import { RegisterUserUseCase } from './register-user.use-case';
import { InMemoryUserRepository } from '../test/in-memory-user.repository';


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

        assert.strictEqual(mockRepo.outbox.length, 1);
        assert.strictEqual(mockRepo.outbox[0].eventType, 'SEND_VERIFICATION_EMAIL');
        assert.strictEqual(mockRepo.outbox[0].payload.email, 'doctor.sarah@telehealth.io');
        assert.strictEqual(mockRepo.outbox[0].payload.token, result.verificationToken);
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
                return true;
            }
        );
    });
});