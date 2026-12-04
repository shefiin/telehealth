import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert';
import { InMemoryUserRepository } from '../test/in-memory-user.repository';
import { ResetPasswordUseCase } from './reset-password.use-case';
import { hashPassword, verifyPassword } from '@core/security/password';
import { generateVerificationToken } from '@core/security/token';
import { BadRequestError } from '@core/errors/app-error';
import { AUTH_ERRORS } from '@modules/identity/domain/constants/auth-errors';

describe('ResetPasswordUseCase (Unit Tests)', () => {
    let mockRepo: InMemoryUserRepository;
    let useCase: ResetPasswordUseCase;
    let resetRawToken: string;
    let userId: string;

    beforeEach(async () => {
        mockRepo = new InMemoryUserRepository();
        useCase = new ResetPasswordUseCase(mockRepo);

        const hashedPassword = await hashPassword('OldPassword123');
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

        const sessionRefresh = generateVerificationToken();
        await mockRepo.createSession({
            userId,
            hashedRefreshToken: sessionRefresh.hashedToken,
            expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        });

        const resetPair = generateVerificationToken();
        resetRawToken = resetPair.rawToken;
        await mockRepo.createPasswordReset({
            userId,
            email: user.email,
            firstName: user.firstName,
            hashedToken: resetPair.hashedToken,
            rawToken: resetPair.rawToken,
            expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        });
    });

    it('should update password, mark reset token as used, and revoke active sessions', async () => {
        await useCase.execute({ token: resetRawToken, newPassword: 'NewPassword456' });

        assert.ok(mockRepo.passwordResets[0].usedAt !== null);
        const isNewValid = await verifyPassword('NewPassword456', mockRepo.authRecords[0].hashedPassword);
        assert.strictEqual(isNewValid, true);
        assert.ok(mockRepo.sessions[0].revokedAt !== null);
        assert.strictEqual(mockRepo.refreshTokens[0].isRevoked, true);
    });

    it('should throw BadRequestError (400) for an invalid token', async () => {
        await assert.rejects(
            () => useCase.execute({ token: 'invalid-token', newPassword: 'NewPassword456' }),
            (err: any) =>
                err instanceof BadRequestError &&
                err.code === AUTH_ERRORS.PASSWORD_RESET_TOKEN_INVALID.code
        );
    });

    it('should throw BadRequestError (400) for an expired reset token', async () => {
        mockRepo.passwordResets[0].expiresAt = new Date(Date.now() - 1000);

        await assert.rejects(
            () => useCase.execute({ token: resetRawToken, newPassword: 'NewPassword456' }),
            (err: any) =>
                err instanceof BadRequestError &&
                err.code === AUTH_ERRORS.PASSWORD_RESET_TOKEN_INVALID.code
        );
    });

    it('should throw BadRequestError (400) if reset token is reused', async () => {
        await useCase.execute({ token: resetRawToken, newPassword: 'NewPassword456' });

        await assert.rejects(
            () => useCase.execute({ token: resetRawToken, newPassword: 'AnotherPassword789' }),
            (err: any) =>
                err instanceof BadRequestError &&
                err.code === AUTH_ERRORS.PASSWORD_RESET_TOKEN_INVALID.code
        );
    });
});

