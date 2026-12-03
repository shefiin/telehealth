import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert';
import { InMemoryUserRepository } from '../test/in-memory-user.repository';
import { RefreshTokenUseCase } from './refresh-token.use-case';
import { hashPassword } from '@core/security/password';
import { generateVerificationToken, hashToken } from '@core/security/token';
import { UnauthorizedError } from '@core/errors/app-error';
import { AUTH_ERRORS } from '@modules/identity/domain/constants/auth-errors';



describe('RefreshTokenUseCase (Unit Tests)', () => {
    let mockRepo: InMemoryUserRepository;
    let useCase: RefreshTokenUseCase;
    let initialRefreshToken: string;

    beforeEach(async () => {
        mockRepo = new InMemoryUserRepository();
        useCase = new RefreshTokenUseCase(mockRepo);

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

        await mockRepo.verifyEmail(hashedToken);

        const refreshPair = generateVerificationToken();
        initialRefreshToken = refreshPair.rawToken;

        await mockRepo.createSession({
            userId: user.id,
            hashedRefreshToken: refreshPair.hashedToken,
            expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        });
    });

    it('should rotate refresh token and issue a new access + refresh token pair', async () => {
        const result = await useCase.execute({ refreshToken: initialRefreshToken });

        assert.ok(result.accessToken);
        assert.ok(result.refreshToken);
        assert.notStrictEqual(result.refreshToken, initialRefreshToken);

        assert.strictEqual(mockRepo.refreshTokens.length, 2);

        const oldTokenRecord = mockRepo.refreshTokens.find(
            (t) => t.hashedRefreshToken === hashToken(initialRefreshToken)
        );
        const newTokenRecord = mockRepo.refreshTokens.find(
            (t) => t.hashedRefreshToken === hashToken(result.refreshToken)
        );

        assert.strictEqual(oldTokenRecord?.isRevoked, true);
        assert.strictEqual(newTokenRecord?.isRevoked, false);
        assert.strictEqual(oldTokenRecord?.sessionId, newTokenRecord?.sessionId);
    });

    it('should throw UnauthorizedError (401) for an invalid or unknown refresh token', async () => {
        await assert.rejects(
            () => useCase.execute({ refreshToken: 'non-existent-token' }),
            (err: any) =>
                err instanceof UnauthorizedError &&
                err.code === AUTH_ERRORS.REFRESH_TOKEN_INVALID.code
        );
    });

    it('should throw UnauthorizedError (401) if the refresh token is expired', async () => {
        mockRepo.refreshTokens[0].expiresAt = new Date(Date.now() - 1000);

        await assert.rejects(
            () => useCase.execute({ refreshToken: initialRefreshToken }),
            (err: any) =>
                err instanceof UnauthorizedError &&
                err.code === AUTH_ERRORS.REFRESH_TOKEN_INVALID.code
        );
    });

    it('should detect stolen-token replay, revoke the entire session, and block the active token', async () => {

        const firstRotation = await useCase.execute({ refreshToken: initialRefreshToken });

        await assert.rejects(
            () => useCase.execute({ refreshToken: initialRefreshToken }),
            (err: any) =>
                err instanceof UnauthorizedError &&
                err.code === AUTH_ERRORS.TOKEN_REUSE_DETECTED.code
        );


        assert.ok(mockRepo.sessions[0].revokedAt !== null);
        assert.ok(mockRepo.refreshTokens.every((t) => t.isRevoked === true));

        await assert.rejects(
            () => useCase.execute({ refreshToken: firstRotation.refreshToken }),
            (err: any) =>
                err instanceof UnauthorizedError &&
                err.code === AUTH_ERRORS.REFRESH_TOKEN_INVALID.code
        );
    });
});