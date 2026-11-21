import { Request, Response, NextFunction } from 'express';
import { sendSuccess } from '@core/utils/response';
import { RegisterUserUseCase } from '@modules/identity/application/use-cases/register-user.use-case';
import { logger } from '@core/logger/logger';


export class AuthController {
    constructor(private registerUserUseCase: RegisterUserUseCase) { }

    register = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        try {
            const user = await this.registerUserUseCase.execute(req.body);
            logger.info(
                {
                    event: 'USER_REGISTERED',
                    userId: user.id,
                    email: user.email,
                    role: user.role,
                    ip: req.ip,
                },
                'User registered successfully'
            );
            sendSuccess(res, 201, user);
        } catch (error) {
            next(error);
        }
    };
}