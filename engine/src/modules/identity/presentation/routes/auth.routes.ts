import { Router } from 'express';
import { validate } from '@core/middlewares/validate.middleware';
import { AuthController } from '@modules/identity/presentation/controllers/auth.controller';
import { RegisterUserUseCase } from '@modules/identity/application/use-cases/register-user.use-case';
import { VerifyEmailUseCase } from '@modules/identity/application/use-cases/verify-email.use-case';
import { UserRepository } from '@modules/identity/infrastructure/repositories/user.repository';
import { registerSchema } from '@modules/identity/presentation/validators/register.validator';
import { LoginUserUseCase } from '@modules/identity/application/use-cases/login-user.use-case';
import { loginSchema } from '../validators/login.validator';
import { createRateLimiter } from '@core/middlewares/rate-limit.middleware';
import { RefreshTokenUseCase } from '@modules/identity/application/use-cases/refresh-token.use-case';
import { refreshTokenSchema } from '@modules/identity/presentation/validators/refresh-token.validator';
import { LogoutUserUseCase } from '@modules/identity/application/use-cases/logout-user.use-case';
import { authenticate } from '@core/middlewares/auth.middleware';
import { redis } from '@core/database/redis';
import { ForgotPasswordUseCase } from '@modules/identity/application/use-cases/forgot-password.use-case';
import { forgotPasswordSchema } from '@modules/identity/presentation/validators/forgot-password.validator';
import { ResetPasswordUseCase } from '@modules/identity/application/use-cases/reset-password.use-case';
import { resetPasswordSchema } from '@modules/identity/presentation/validators/reset-password.validator';
import { LogoutAllUseCase } from '@modules/identity/application/use-cases/logout-all.use-case';
import { ResendVerificationUseCase } from '@modules/identity/application/use-cases/resend-verification.use-case';
import { resendVerificationSchema } from '@modules/identity/presentation/validators/resend-verification.validator';


const authRouter = Router();


const userRepository = new UserRepository();
const registerUserUseCase = new RegisterUserUseCase(userRepository);
const loginUserUseCase = new LoginUserUseCase(userRepository);
const verifyEmailUseCase = new VerifyEmailUseCase(userRepository);
const refreshTokenUseCase = new RefreshTokenUseCase(userRepository);
const logoutUserUseCase = new LogoutUserUseCase(userRepository, async (sessionId) => {
    await redis.set(`revoked_session:${sessionId}`, '1', 'EX', 15 * 60);
});
const forgotPasswordUseCase = new ForgotPasswordUseCase(userRepository);
const resetPasswordUseCase = new ResetPasswordUseCase(userRepository);
const logoutAllUseCase = new LogoutAllUseCase(userRepository, async (sessionIds) => {
    const pipeline = redis.pipeline();
    for (const id of sessionIds) {
        pipeline.set(`revoked_session:${id}`, '1', 'EX', 15 * 60);
    }
    await pipeline.exec();
});
const resendVerificationUseCase = new ResendVerificationUseCase(userRepository);
const authController = new AuthController(
    registerUserUseCase,
    verifyEmailUseCase,
    loginUserUseCase,
    refreshTokenUseCase,
    logoutUserUseCase,
    forgotPasswordUseCase,
    resetPasswordUseCase,
    logoutAllUseCase,
    resendVerificationUseCase
);


const registerRateLimiter = createRateLimiter({
    prefix: 'register',
    capacity: 5,
    refillRatePerSecond: 5 / 900,
    ttlSeconds: 900,
});

const loginIpLimiter = createRateLimiter({
    prefix: 'login-ip',
    capacity: 20,
    refillRatePerSecond: 20 / 900,
    ttlSeconds: 900,
});

const loginAccountLimiter = createRateLimiter({
    prefix: 'login-account',
    capacity: 5,
    refillRatePerSecond: 5 / 900,
    ttlSeconds: 900,
    keyGenerator: (req) => `${req.ip || 'unknown'}:${req.body.email}`,
});

const refreshRateLimiter = createRateLimiter({
    prefix: 'refresh',
    capacity: 30,
    refillRatePerSecond: 30 / 900,
    ttlSeconds: 900,
});

const forgotPasswordRateLimiter = createRateLimiter({
    prefix: 'forgot-password',
    capacity: 5,
    refillRatePerSecond: 5 / 900,
    ttlSeconds: 900,
});

const resetPasswordRateLimiter = createRateLimiter({
    prefix: 'reset-password',
    capacity: 10,
    refillRatePerSecond: 10 / 900,
    ttlSeconds: 900,
});

const resendVerificationRateLimiter = createRateLimiter({
    prefix: 'resend-verification',
    capacity: 5,
    refillRatePerSecond: 5 / 900,
    ttlSeconds: 900,
});


authRouter.post('/register', registerRateLimiter, validate(registerSchema), authController.register);
authRouter.post('/verify-email', authController.verifyEmail);
authRouter.post('/resend-verification', resendVerificationRateLimiter, validate(resendVerificationSchema), authController.resendVerification);
authRouter.post('/login', loginIpLimiter, validate(loginSchema), loginAccountLimiter, authController.login);
authRouter.post('/refresh', refreshRateLimiter, validate(refreshTokenSchema), authController.refresh);
authRouter.post('/logout', authenticate, authController.logout);
authRouter.post('/logout-all', authenticate, authController.logoutAll);
authRouter.post('/forgot-password', forgotPasswordRateLimiter, validate(forgotPasswordSchema), authController.forgotPassword);
authRouter.post('/reset-password', resetPasswordRateLimiter, validate(resetPasswordSchema), authController.resetPassword);


export default authRouter;


