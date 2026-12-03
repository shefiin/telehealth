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


const authRouter = Router();


const userRepository = new UserRepository();
const registerUserUseCase = new RegisterUserUseCase(userRepository);
const loginUserUseCase = new LoginUserUseCase(userRepository);
const verifyEmailUseCase = new VerifyEmailUseCase(userRepository);
const refreshTokenUseCase = new RefreshTokenUseCase(userRepository);
const authController = new AuthController(
    registerUserUseCase,
    verifyEmailUseCase,
    loginUserUseCase,
    refreshTokenUseCase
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


authRouter.post('/register', registerRateLimiter, validate(registerSchema), authController.register);
authRouter.post('/verify-email', authController.verifyEmail);
authRouter.post('/login', loginIpLimiter, validate(loginSchema), loginAccountLimiter, authController.login);
authRouter.post('/refresh', refreshRateLimiter, validate(refreshTokenSchema), authController.refresh);


export default authRouter;


