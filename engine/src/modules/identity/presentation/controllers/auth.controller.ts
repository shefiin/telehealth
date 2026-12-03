import { Request, Response, NextFunction } from 'express';
import { sendSuccess } from '@core/utils/response';
import { RegisterUserUseCase } from '@modules/identity/application/use-cases/register-user.use-case';
import { LoginUserUseCase } from '@modules/identity/application/use-cases/login-user.use-case';
import { VerifyEmailUseCase } from '@modules/identity/application/use-cases/verify-email.use-case';
import { logger } from '@core/logger/logger';
import { RefreshTokenUseCase } from '@modules/identity/application/use-cases/refresh-token.use-case';


export class AuthController {
    constructor(
        private registerUserUseCase: RegisterUserUseCase,
        private verifyEmailUseCase: VerifyEmailUseCase,
        private loginUseCase: LoginUserUseCase,
        private refreshTokenUseCase: RefreshTokenUseCase,
    ) { }

    register = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        try {
            const { user, verificationToken } = await this.registerUserUseCase.execute(req.body);
            logger.info(
                {
                    event: 'USER_REGISTERED',
                    userId: user.id,
                    email: user.email,
                    role: user.role,
                    ip: req.ip,
                    // FIXME(security): Remove raw verificationToken from logs before prod
                    verificationToken,
                },
                'User registered successfully'
            );
            sendSuccess(res, 201, user);
        } catch (error) {
            next(error);
        }
    };

    verifyEmail = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        try {
            const token = req.query.token as string;
            const user = await this.verifyEmailUseCase.execute({ token });

            logger.info(
                {
                    event: 'EMAIL_VERIFIED',
                    userId: user.id,
                    email: user.email,
                    ip: req.ip,
                },
                'User email verified successfully'
            );

            sendSuccess(res, 200, {
                message: 'Email verified successfully',
                user,
            });
        } catch (error) {
            next(error);
        }
    };

    login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        try {
            const result = await this.loginUseCase.execute(req.body);

            logger.info(
                {
                    event: 'USER_LOGGED_IN',
                    userId: result.user.id,
                    email: result.user.email,
                    role: result.user.role,
                    ip: req.ip,
                },
                'User logged in successfully'
            );
            sendSuccess(res, 200, result);
        } catch (error) {
            next(error);
        }
    };

    refresh = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        try {
            const result = await this.refreshTokenUseCase.execute(req.body);
            sendSuccess(res, 200, result);
        } catch (error) {
            next(error);
        }
    };
}