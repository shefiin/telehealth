import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert';
import { InMemoryUserRepository } from '../test/in-memory-user.repository';
import { ForgotPasswordUseCase } from './forgot-password.use-case';
import { hashPassword } from '@core/security/password';
import { generateVerificationToken, hashToken } from '@core/security/token';

describe('ForgotPasswordUseCase (Unit Tests)', () => {
    let mockRepo: InMemoryUserRepository;
    let useCase: ForgotPasswordUseCase;
    const userEmail = 'dr.maya@telehealth.io';

    beforeEach(async () => {
        mockRepo = new InMemoryUserRepository();
        useCase = new ForgotPasswordUseCase(mockRepo);

        const hashedPassword = await hashPassword('12345678');
        const { rawToken, hashedToken } = generateVerificationToken();

        await mockRepo.registerUser({
            userData: {
                email: userEmail,
                role: 'doctor',
                firstName: 'Maya',
                lastName: 'Patel',
            },
            hashedPassword,
            hashedToken,
            rawToken,
            verificationExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        });
    });

    it('should create a password reset token and enqueue outbox email for an existing user', async () => {
        await useCase.execute({ email: userEmail });

        assert.strictEqual(mockRepo.passwordResets.length, 1);
        const resetOutbox = mockRepo.outbox.filter(
            (e) => e.eventType === 'SEND_PASSWORD_RESET_EMAIL'
        );
        assert.strictEqual(resetOutbox.length, 1);
        assert.strictEqual(resetOutbox[0].payload.email, userEmail);
        assert.strictEqual(
            mockRepo.passwordResets[0].hashedToken,
            hashToken(resetOutbox[0].payload.token)
        );
    });

    it('should complete silently without creating tokens for an unknown email (anti-enumeration)', async () => {
        await useCase.execute({ email: 'unknown@telehealth.io' });

        assert.strictEqual(mockRepo.passwordResets.length, 0);
        const resetOutbox = mockRepo.outbox.filter(
            (e) => e.eventType === 'SEND_PASSWORD_RESET_EMAIL'
        );
        assert.strictEqual(resetOutbox.length, 0);
    });

    it('should replace any previous unused reset token when requested again', async () => {
        await useCase.execute({ email: userEmail });
        const firstHash = mockRepo.passwordResets[0].hashedToken;

        await useCase.execute({ email: userEmail });

        assert.strictEqual(mockRepo.passwordResets.length, 1);
        assert.notStrictEqual(mockRepo.passwordResets[0].hashedToken, firstHash);
    });
});

