import { describe, it, beforeEach } from "node:test";
import assert from 'node:assert';
import { InMemoryUserRepository } from "../test/in-memory-user.repository";
import { LoginUserUseCase } from "./login-user.use-case";
import { hashPassword } from "@core/security/password";
import { generateVerificationToken } from "@core/security/token";
import { AUTH_ERRORS } from "@modules/identity/domain/constants/auth-errors";
import { ForbiddenError, UnauthorizedError } from "@core/errors/app-error";


describe('LoginUserUseCase (Unit Tests)', () => {
    let mockRepo: InMemoryUserRepository;;
    let useCase: LoginUserUseCase;
    const userEmail = 'dr.shefin@telehealth.io';
    const userPassword = '12345678';

    beforeEach(async () => {
        mockRepo = new InMemoryUserRepository();
        useCase = new LoginUserUseCase(mockRepo);

        const hashedPassword = await hashPassword(userPassword);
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

        await mockRepo.verifyEmail(hashedToken);
    });

    it('should log in a verified user and return tokens + session', async () => {
        const result = await useCase.execute({ email: userEmail, password: userPassword });

        assert.strictEqual(result.user.email, userEmail);
        assert.ok(result.accessToken);
        assert.ok(result.refreshToken);
        assert.strictEqual(mockRepo.refreshTokens.length, 1);
    });

    it('should throw UnathorizedError (401) if email does not exist', async () => {
        await assert.rejects(
            () => useCase.execute({ email: 'unknown@telehealth.io', password: userPassword }),
            (err: any) => err instanceof UnauthorizedError && err.code === AUTH_ERRORS.INVALID_CREDENTIALS.code
        );
    });

    it('should throw UnauthorizedError (401) on wrong password and increment failed attempts', async () => {
        await assert.rejects(
            () => useCase.execute({ email: userEmail, password: 'WrongPassword!' }),
            (err: any) => err instanceof UnauthorizedError && err.code === AUTH_ERRORS.INVALID_CREDENTIALS.code
        );
        assert.strictEqual(mockRepo.authRecords[0].failedAttempts, 1);
    });

    it('should throw ForbiddenError (403) if password is valid but email is not verified', async () => {
        const hashedPassword = await hashPassword(userPassword);
        const { rawToken, hashedToken } = generateVerificationToken();

        await mockRepo.registerUser({
            userData: { email: 'unverified@telehealth.io', role: 'patient', firstName: 'Sam' },
            hashedPassword,
            hashedToken,
            rawToken,
            verificationExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        });

        await assert.rejects(
            () => useCase.execute({ email: 'unverified@telehealth.io', password: userPassword }),
            (err: any) => err instanceof ForbiddenError && err.code === AUTH_ERRORS.EMAIL_NOT_VERIFIED.code
        );
    });

    it('should lock account (403 ACCOUNT_LOCKED) after 5 failed attempts', async () => {
        for (let i = 0; i < 5; i++) {
            await assert.rejects(
                () => useCase.execute({ email: userEmail, password: 'WrongPassword!' }),
                UnauthorizedError
            );
        }

        await assert.rejects(
            () => useCase.execute({ email: userEmail, password: userPassword }),
            (err: any) => err instanceof ForbiddenError && err.code === AUTH_ERRORS.ACCOUNT_LOCKED.code
        );
    });

})