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


const authRouter = Router();


const userRepository = new UserRepository();
const registerUserUseCase = new RegisterUserUseCase(userRepository);
const loginUserUseCase = new LoginUserUseCase(userRepository);
const verifyEmailUseCase = new VerifyEmailUseCase(userRepository);
const authController = new AuthController(registerUserUseCase, verifyEmailUseCase, loginUserUseCase);


const registerRateLimiter = createRateLimiter({
    prefix: 'register',
    capacity: 5,
    refillRatePerSecond: 5 / 900,
    ttlSeconds: 900,
});


authRouter.post('/register', registerRateLimiter, validate(registerSchema), authController.register);
authRouter.get('/verify-email', authController.verifyEmail);
authRouter.post('/login', validate(loginSchema), authController.login);


export default authRouter;


