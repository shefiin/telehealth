import { ForbiddenError, UnauthorizedError } from "@core/errors/app-error";
import { generateAccessToken } from "@core/security/jwt";
import { verifyPassword } from "@core/security/password";
import { generateVerificationToken } from "@core/security/token";
import { AUTH_ERRORS } from "@modules/identity/domain/constants/auth-errors";
import { IUserRepository } from "@modules/identity/domain/repositories/user.repository.interface";
import { User } from "@modules/identity/public";


export interface LoginDTO {
    email: string;
    password: string;
}

export interface LoginResponseDTO {
    user: User;
    accessToken: string;
    refreshToken: string;
}


export class LoginUserUseCase {
    constructor(private userRepository: IUserRepository) { }

    async execute(data: LoginDTO): Promise<LoginResponseDTO> {
        const authRecord = await this.userRepository.findAuthByEmail(data.email);
        if (!authRecord) {
            throw new UnauthorizedError(
                AUTH_ERRORS.INVALID_CREDENTIALS.message,
                AUTH_ERRORS.INVALID_CREDENTIALS.code
            )
        }
        const { user, hashedPassword, lockedUntil } = authRecord
        const isAccountLocked = lockedUntil && new Date() < new Date(lockedUntil)
        if (isAccountLocked) {
            throw new ForbiddenError(
                AUTH_ERRORS.ACCOUNT_LOCKED.message,
                AUTH_ERRORS.ACCOUNT_LOCKED.code
            )
        }

        const isPasswordValid = await verifyPassword(data.password, hashedPassword);
        if (!isPasswordValid) {
            await this.userRepository.incrementFailedLoginAttempts(user.id);
            throw new UnauthorizedError(
                AUTH_ERRORS.INVALID_CREDENTIALS.message,
                AUTH_ERRORS.INVALID_CREDENTIALS.code
            );
        }

        const accessToken = generateAccessToken({
            userId: user.id,
            email: user.email,
            role: user.role,
        });

        const { rawToken: refreshToken, hashedToken } = generateVerificationToken();
        const refreshExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

        await this.userRepository.createSession(user.id, hashedToken, refreshExpiresAt);

        return {
            user,
            accessToken,
            refreshToken
        };
    }
}
