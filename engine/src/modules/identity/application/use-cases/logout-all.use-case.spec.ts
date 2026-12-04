import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert';
import { InMemoryUserRepository } from '../test/in-memory-user.repository';
import { LogoutAllUseCase } from './logout-all.use-case';
import { hashPassword } from '@core/security/password';
import { generateVerificationToken } from '@core/security/token';

describe('LogoutAllUseCase (Unit Tests)', () => {
    let mockRepo: InMemoryUserRepository;
    let useCase: LogoutAllUseCase;
    let cachedRevokedIds: string[];
    let userId: string;
    let otherUserId: string;

    beforeEach(async () => {
        mockRepo = new InMemoryUserRepository();
        cachedRevokedIds = [];
        useCase = new LogoutAllUseCase(mockRepo, async (ids) => {
            cachedRevokedIds.push(...ids);
        });

        const hashedPassword = await hashPassword('12345678');

        const pair1 = generateVerificationToken();
        const user1 = await mockRepo.registerUser({
            userData: {
                email: 'dr.maya@telehealth.io',
                role: 'doctor',
                firstName: 'Maya',
                lastName: 'Patel',
            },
            hashedPassword,
            hashedToken: pair1.hashedToken,
            rawToken: pair1.rawToken,
            verificationExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        });
        userId = user1.id;

        const pair2 = generateVerificationToken();
        const user2 = await mockRepo.registerUser({
            userData: {
                email: 'patient.sam@telehealth.io',
                role: 'patient',
                firstName: 'Sam',
            },
            hashedPassword,
            hashedToken: pair2.hashedToken,
            rawToken: pair2.rawToken,
            verificationExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        });
        otherUserId = user2.id;

        const rt1 = generateVerificationToken();
        const rt2 = generateVerificationToken();
        const rtOther = generateVerificationToken();

        await mockRepo.createSession({
            userId,
            hashedRefreshToken: rt1.hashedToken,
            expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        });
        await mockRepo.createSession({
            userId,
            hashedRefreshToken: rt2.hashedToken,
            expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        });
        await mockRepo.createSession({
            userId: otherUserId,
            hashedRefreshToken: rtOther.hashedToken,
            expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        });
    });

    it('should revoke all active sessions and refresh tokens for the user', async () => {
        await useCase.execute({ userId });

        const userSessions = mockRepo.sessions.filter((s) => s.userId === userId);
        const userTokens = mockRepo.refreshTokens.filter((t) => t.userId === userId);

        assert.strictEqual(userSessions.length, 2);
        assert.ok(userSessions.every((s) => s.revokedAt !== null));
        assert.ok(userTokens.every((t) => t.isRevoked === true));
        assert.strictEqual(cachedRevokedIds.length, 2);
    });

    it('should not revoke sessions belonging to other users', async () => {
        await useCase.execute({ userId });

        const otherSessions = mockRepo.sessions.filter((s) => s.userId === otherUserId);
        const otherTokens = mockRepo.refreshTokens.filter((t) => t.userId === otherUserId);

        assert.strictEqual(otherSessions[0].revokedAt, null);
        assert.strictEqual(otherTokens[0].isRevoked, false);
    });

    it('should be idempotent when no active sessions remain', async () => {
        await useCase.execute({ userId });
        cachedRevokedIds = [];

        await useCase.execute({ userId });
        assert.deepStrictEqual(cachedRevokedIds, []);
    });
});

