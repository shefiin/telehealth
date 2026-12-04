import { IUserRepository } from '@modules/identity/domain/repositories/user.repository.interface';
import { BadRequestError } from '@core/errors/app-error';
import { AUTH_ERRORS } from '@modules/identity/domain/constants/auth-errors';
import { hashToken } from '@core/security/token';
import { hashPassword } from '@core/security/password';

export interface ResetPasswordDTO {
    token: string;
    newPassword: string;
}

export class ResetPasswordUseCase {
    constructor(private userRepository: IUserRepository) { }

    async execute({ token, newPassword }: ResetPasswordDTO): Promise<void> {
        const hashedToken = hashToken(token);
        const newHashedPassword = await hashPassword(newPassword);

        const userId = await this.userRepository.resetPassword({
            hashedToken,
            newHashedPassword,
        });

        if (!userId) {
            throw new BadRequestError(
                AUTH_ERRORS.PASSWORD_RESET_TOKEN_INVALID.message,
                AUTH_ERRORS.PASSWORD_RESET_TOKEN_INVALID.code
            );
        }
    }
}

