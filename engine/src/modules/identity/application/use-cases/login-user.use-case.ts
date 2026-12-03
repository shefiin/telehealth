import { ForbiddenError, UnauthorizedError } from "@core/errors/app-error";
import { generateAccessToken } from "@core/security/jwt";
import { verifyPassword } from "@core/security/password";
import { generateVerificationToken } from "@core/security/token";
import { AUTH_ERRORS } from "@modules/identity/domain/constants/auth-errors";
import { IUserRepository } from "@modules/identity/domain/repositories/user.repository.interface";
import { LoginDTO, LoginResponseDTO } from "../dtos/login.dto";
import { DUMMY_PASSWORD_HASH } from "@core/security/password";




export class LoginUserUseCase {
    constructor(private userRepository: IUserRepository) { }

    async execute(data: LoginDTO): Promise<LoginResponseDTO> {
        const authRecord = await this.userRepository.findAuthByEmail(data.email);
        if (!authRecord) {
            await verifyPassword(data.password, DUMMY_PASSWORD_HASH);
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

        if (!user.isEmailVerified) {
            throw new ForbiddenError(
                AUTH_ERRORS.EMAIL_NOT_VERIFIED.message,
                AUTH_ERRORS.EMAIL_NOT_VERIFIED.code
            );
        }

        const { rawToken: refreshToken, hashedToken } = generateVerificationToken();
        const refreshExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

        const sessionId = await this.userRepository.createSession({
            userId: user.id,
            hashedRefreshToken: hashedToken,
            expiresAt: refreshExpiresAt,
            userAgent: data.userAgent,
            ipAddress: data.ipAddress,
        })

        const accessToken = generateAccessToken({
            userId: user.id,
            email: user.email,
            role: user.role,
            sessionId
        });

        return {
            user,
            accessToken,
            refreshToken
        };
    }
}
