import { BadRequestError } from "@core/errors/app-error";
import { hashToken } from "@core/security/token";
import { IUserRepository } from "@modules/identity/domain/repositories/user.repository.interface";
import { User } from '@modules/identity/domain/entities/user.entity';
import { AUTH_ERRORS } from "@modules/identity/domain/constants/auth-errors";

export interface VerifyEmailDTO {
    token: string;
}

export class VerifyEmailUseCase {
    constructor(
        private userRepository: IUserRepository
    ) { }

    async execute(dto: VerifyEmailDTO): Promise<User> {
        if (!dto.token || typeof dto.token !== 'string') {
            throw new BadRequestError(
                AUTH_ERRORS.TOKEN_REQUIRED.message,
                AUTH_ERRORS.TOKEN_REQUIRED.code
            );
        }

        const hashedToken = hashToken(dto.token);

        const user = await this.userRepository.verifyEmail(hashedToken);

        if (!user) {
            throw new BadRequestError(
                AUTH_ERRORS.TOKEN_INVALID_OR_EXPIRED.message,
                AUTH_ERRORS.TOKEN_INVALID_OR_EXPIRED.code
            );
        }

        return user;
    }
}