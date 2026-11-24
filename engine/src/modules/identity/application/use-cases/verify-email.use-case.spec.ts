import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert';
import { BadRequestError } from '@core/errors/app-error';
import { AUTH_ERRORS } from '@modules/identity/domain/constants/auth-errors';
import { generateVerificationToken } from '@core/security/token';
import { VerifyEmailUseCase } from './verify-email.use-case';
import { InMemoryUserRepository } from '../test/in-memory-user.repository';



describe('VerifyEmailUseCase (Unit Tests)', () => {
    let mockRepo: InMemoryUserRepository;
    let useCase: VerifyEmailUseCase;
    let validRawToken: string;

    beforeEach(async () => {
        mockRepo = new InMemoryUserRepository();
        useCase = new VerifyEmailUseCase(mockRepo);

        // Generate real cryptographic token pair
        const { rawToken, hashedToken } = generateVerificationToken();
        validRawToken = rawToken;

        // Register a test user with a 24-hour expiration token
        await mockRepo.registerUser({
            userData: {
                email: 'patient.john@telehealth.io',
                role: 'patient',
                firstName: 'John',
            },
            hashedPassword: 'dummy-hashed-pass',
            hashedToken,
            rawToken: validRawToken,
            verificationExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        });
    });

    it('should successfully verify email when given a valid token', async () => {
        const verifiedUser = await useCase.execute({ token: validRawToken });

        assert.strictEqual(verifiedUser.isEmailVerified, true);
        assert.strictEqual(verifiedUser.email, 'patient.john@telehealth.io');
        // Token must be deleted from memory
        assert.strictEqual(mockRepo.tokens.length, 0);
    });

    it('should throw BadRequestError if token is missing or empty', async () => {
        await assert.rejects(
            async () => {
                await useCase.execute({ token: '' });
            },
            (err: any) => {
                assert.ok(err instanceof BadRequestError);
                assert.strictEqual(err.statusCode, 400);
                assert.strictEqual(err.code, AUTH_ERRORS.TOKEN_REQUIRED.code);
                return true;
            }
        );
    });

    it('should throw BadRequestError for a non-existent or invalid token', async () => {
        await assert.rejects(
            async () => {
                await useCase.execute({ token: 'completely-fake-token' });
            },
            (err: any) => {
                assert.ok(err instanceof BadRequestError);
                assert.strictEqual(err.statusCode, 400);
                assert.strictEqual(err.code, AUTH_ERRORS.TOKEN_INVALID_OR_EXPIRED.code);
                return true;
            }
        );
    });

    it('should throw BadRequestError if the verification token has expired', async () => {
        // Manually expire the token in the mock database
        mockRepo.tokens[0].expiresAt = new Date(Date.now() - 1000);

        await assert.rejects(
            async () => {
                await useCase.execute({ token: validRawToken });
            },
            (err: any) => {
                assert.ok(err instanceof BadRequestError);
                assert.strictEqual(err.statusCode, 400);
                assert.strictEqual(err.code, AUTH_ERRORS.TOKEN_INVALID_OR_EXPIRED.code);
                return true;
            }
        );
    });

    it('should throw BadRequestError on replay attack (clicking the link twice)', async () => {
        // First click: succeeds
        await useCase.execute({ token: validRawToken });

        // Second click: must fail because token was deleted
        await assert.rejects(
            async () => {
                await useCase.execute({ token: validRawToken });
            },
            (err: any) => {
                assert.ok(err instanceof BadRequestError);
                assert.strictEqual(err.statusCode, 400);
                assert.strictEqual(err.code, AUTH_ERRORS.TOKEN_INVALID_OR_EXPIRED.code);
                return true;
            }
        );
    });
});



