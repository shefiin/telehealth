import { Request, Response, NextFunction } from 'express';
import { sendSuccess } from '@core/utils/response';
import { RegisterUserUseCase } from '@modules/identity/application/use-cases/register-user.use-case';
import { LoginUserUseCase } from '@modules/identity/application/use-cases/login-user.use-case';
import { VerifyEmailUseCase } from '@modules/identity/application/use-cases/verify-email.use-case';
import { logger } from '@core/logger/logger';
import { RefreshTokenUseCase } from '@modules/identity/application/use-cases/refresh-token.use-case';
import { LogoutUserUseCase } from '@modules/identity/application/use-cases/logout-user.use-case';
import { ForgotPasswordUseCase } from '@modules/identity/application/use-cases/forgot-password.use-case';
import { ResetPasswordUseCase } from '@modules/identity/application/use-cases/reset-password.use-case';
import { LogoutAllUseCase } from '@modules/identity/application/use-cases/logout-all.use-case';
import { ResendVerificationUseCase } from '@modules/identity/application/use-cases/resend-verification.use-case';


export class AuthController {
    constructor(
        private registerUserUseCase: RegisterUserUseCase,
        private verifyEmailUseCase: VerifyEmailUseCase,
        private loginUseCase: LoginUserUseCase,
        private refreshTokenUseCase: RefreshTokenUseCase,
        private logoutUserUseCase: LogoutUserUseCase,
        private forgotPasswordUseCase: ForgotPasswordUseCase,
        private resetPasswordUseCase: ResetPasswordUseCase,
        private logoutAllUseCase: LogoutAllUseCase,
        private resendVerificationUseCase: ResendVerificationUseCase,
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

    logout = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        try {
            const { userId, sessionId } = req.user!;
            await this.logoutUserUseCase.execute({ userId, sessionId });

            logger.info(
                {
                    event: 'USER_LOGGED_OUT',
                    userId,
                    sessionId,
                    ip: req.ip,
                },
                'User logged out successfully'
            );

            sendSuccess(res, 200, { message: 'Logged out successfully' });
        } catch (error) {
            next(error);
        }
    };

    forgotPassword = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        try {
            await this.forgotPasswordUseCase.execute(req.body);
            sendSuccess(res, 200, {
                message: 'If an account with that email exists, a password reset link has been sent.',
            });
        } catch (error) {
            next(error);
        }
    };

    resetPassword = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        try {
            await this.resetPasswordUseCase.execute(req.body);
            sendSuccess(res, 200, {
                message: 'Password reset successfully. Please sign in with your new password.',
            });
        } catch (error) {
            next(error);
        }
    };

    logoutAll = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        try {
            const { userId } = req.user!;
            await this.logoutAllUseCase.execute({ userId });

            logger.info(
                {
                    event: 'USER_LOGGED_OUT_ALL',
                    userId,
                    ip: req.ip,
                },
                'User logged out of all sessions successfully'
            );

            sendSuccess(res, 200, { message: 'Logged out of all sessions successfully' });
        } catch (error) {
            next(error);
        }
    };

    resendVerification = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        try {
            await this.resendVerificationUseCase.execute(req.body);
            sendSuccess(res, 200, {
                message: 'If an unverified account with that email exists, a verification link has been sent.',
            });
        } catch (error) {
            next(error);
        }
    };
}