import { Router } from 'express';
import { validate } from '@core/middlewares/validate.middleware';
import { AuthController } from '@modules/identity/presentation/controllers/auth.controller';
import { RegisterUserUseCase } from '@modules/identity/application/use-cases/register-user.use-case';
import { UserRepository } from '@modules/identity/infrastructure/repositories/user.repository';
import { registerSchema } from '@modules/identity/presentation/validators/register.validator';


const authRouter = Router();


const userRepository = new UserRepository();
const registerUserUseCase = new RegisterUserUseCase(userRepository);
const authController = new AuthController(registerUserUseCase);


authRouter.post('/register', validate(registerSchema), authController.register);

export default authRouter;


