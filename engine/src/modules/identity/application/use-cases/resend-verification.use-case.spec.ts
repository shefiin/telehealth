import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert';
import { InMemoryUserRepository } from '../test/in-memory-user.repository';
import { ResendVerificationUseCase } from './resend-verification.use-case';
import { hashPassword } from '@core/security/password';
import { generateVerificationToken, hashToken } from '@core/security/token';

describe('ResendVerificationUseCase (Unit Tests)', () => {
    let mockRepo: InMemoryUserRepository;
    let useCase: ResendVerificationUseCase;
    const userEmail = 'dr.maya@telehealth.io';
    let initialHashedToken: string;

    beforeEach(async () => {
        mockRepo = new InMemoryUserRepository();
        useCase = new ResendVerificationUseCase(mockRepo);

        const hashedPassword = await hashPassword('12345678');
        const { rawToken, hashedToken } = generateVerificationToken();
        initialHashedToken = hashedToken;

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

    it('should replace old verification token and enqueue a new verification email for unverified user', async () => {
        await useCase.execute({ email: userEmail });

        assert.strictEqual(mockRepo.tokens.length, 1);
        assert.notStrictEqual(mockRepo.tokens[0].hashedToken, initialHashedToken);

        const emailEvents = mockRepo.outbox.filter(
            (e) => e.eventType === 'SEND_VERIFICATION_EMAIL'
        );
        assert.strictEqual(emailEvents.length, 2);
        assert.strictEqual(
            mockRepo.tokens[0].hashedToken,
            hashToken(emailEvents[1].payload.token)
        );
    });

    it('should complete silently if user is already verified', async () => {
        await mockRepo.verifyEmail(initialHashedToken);
        const outboxCountBefore = mockRepo.outbox.length;

        await useCase.execute({ email: userEmail });

        assert.strictEqual(mockRepo.tokens.length, 0);
        assert.strictEqual(mockRepo.outbox.length, outboxCountBefore);
    });

    it('should complete silently for an unknown email (anti-enumeration)', async () => {
        const outboxCountBefore = mockRepo.outbox.length;

        await useCase.execute({ email: 'unknown@telehealth.io' });

        assert.strictEqual(mockRepo.tokens.length, 1);
        assert.strictEqual(mockRepo.tokens[0].hashedToken, initialHashedToken);
        assert.strictEqual(mockRepo.outbox.length, outboxCountBefore);
    });
});

