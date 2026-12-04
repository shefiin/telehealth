import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert';
import { InMemoryUserRepository } from '../test/in-memory-user.repository';
import { LogoutUserUseCase } from './logout-user.use-case';
import { hashPassword } from '@core/security/password';
import { generateVerificationToken } from '@core/security/token';

describe('LogoutUserUseCase (Unit Tests)', () => {
    let mockRepo: InMemoryUserRepository;
    let useCase: LogoutUserUseCase;
    let revokedCacheIds: string[];
    let userId: string;
    let sessionId: string;

    beforeEach(async () => {
        mockRepo = new InMemoryUserRepository();
        revokedCacheIds = [];
        useCase = new LogoutUserUseCase(mockRepo, async (id) => {
            revokedCacheIds.push(id);
        });

        const hashedPassword = await hashPassword('12345678');
        const { rawToken, hashedToken } = generateVerificationToken();

        const user = await mockRepo.registerUser({
            userData: {
                email: 'dr.maya@telehealth.io',
                role: 'doctor',
                firstName: 'Maya',
                lastName: 'Patel',
            },
            hashedPassword,
            hashedToken,
            rawToken,
            verificationExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        });
        userId = user.id;

        const refreshPair = generateVerificationToken();
        sessionId = await mockRepo.createSession({
            userId,
            hashedRefreshToken: refreshPair.hashedToken,
            expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        });
    });

    it('should revoke the session, its refresh tokens, and mark the session in cache', async () => {
        await useCase.execute({ userId, sessionId });

        assert.ok(mockRepo.sessions[0].revokedAt !== null);
        assert.strictEqual(mockRepo.refreshTokens[0].isRevoked, true);
        assert.deepStrictEqual(revokedCacheIds, [sessionId]);
    });

    it('should be idempotent when called multiple times', async () => {
        await useCase.execute({ userId, sessionId });
        const firstRevokedAt = mockRepo.sessions[0].revokedAt;

        await useCase.execute({ userId, sessionId });

        assert.strictEqual(mockRepo.sessions[0].revokedAt, firstRevokedAt);
        assert.strictEqual(mockRepo.refreshTokens[0].isRevoked, true);
    });

    it('should not revoke a session belonging to another user', async () => {
        await useCase.execute({ userId: 'another-user-id', sessionId });

        assert.strictEqual(mockRepo.sessions[0].revokedAt, null);
        assert.strictEqual(mockRepo.refreshTokens[0].isRevoked, false);
    });
});

