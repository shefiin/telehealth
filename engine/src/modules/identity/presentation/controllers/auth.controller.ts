import { Request, Response, NextFunction } from "express";
import { RegisterUserUseCase } from "../../application/use-cases/register-user.use-case";
import { sendSuccess } from "../../../../core/utils/response";


export class AuthController {
    constructor(private registerUserUseCase: RegisterUserUseCase) { }

    register = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        try {
            const user = await this.registerUserUseCase.execute(req.body);
            sendSuccess(res, 201, user);
        } catch (error) {
            next(error);
        }
    }
}