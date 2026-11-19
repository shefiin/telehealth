import { Router } from "express"
import { AuthController } from "../controllers/auth.controller"
import { RegisterUserUseCase } from "../../application/use-cases/register-user.use-case"
import { UserRepository } from "../../infrastructure/repositories/user.repository"
import { validate } from "../../../../core/middlewares/validate.middleware"
import { registerSchema } from "../validators/register.validator"


const authRouter = Router();


const userRepository = new UserRepository();
const registerUserUseCase = new RegisterUserUseCase(userRepository);
const authController = new AuthController(registerUserUseCase);


authRouter.post('/register', validate(registerSchema), authController.register);

export default authRouter;


