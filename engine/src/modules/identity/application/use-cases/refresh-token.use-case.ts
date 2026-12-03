import { IUserRepository } from "@modules/identity/domain/repositories/user.repository.interface";
import { UnauthorizedError } from '@core/errors/app-error';
import { AUTH_ERRORS } from '@modules/identity/domain/constants/auth-errors';
import { generateVerificationToken, hashToken } from '@core/security/token';
import { generateAccessToken } from '@core/security/jwt';
import { logger } from "@core/logger/logger";


export interface RefreshTokenDTO {
    refreshToken: string;
}

export interface RefreshTokenResponseDTO {
    accessToken: string;
    refreshToken: string;
}


export class RefreshTokenUseCase {
    constructor(private userRepository: IUserRepository) { }

    async execute(dto: RefreshTokenDTO): Promise<RefreshTokenResponseDTO> {
        if (!dto.refreshToken || typeof dto.refreshToken !== 'string') {
            throw new UnauthorizedError(
                AUTH_ERRORS.REFRESH_TOKEN_INVALID.message,
                AUTH_ERRORS.REFRESH_TOKEN_INVALID.code
            );
        }

        const currentHashedToken = hashToken(dto.refreshToken);
        const { rawToken: newRefreshToken, hashedToken: newHashedToken } = generateVerificationToken();
        const newExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

        const result = await this.userRepository.rotateRefreshToken({
            currentHashedToken,
            newHashedToken,
            newExpiresAt,
        });

        if (result.status === 'INVALID_OR_EXPIRED') {
            throw new UnauthorizedError(
                AUTH_ERRORS.REFRESH_TOKEN_INVALID.message,
                AUTH_ERRORS.REFRESH_TOKEN_INVALID.code
            );
        }

        if (result.status === 'REUSE_DETECTED') {
            logger.warn(
                {
                    event: 'REFRESH_TOKEN_REUSE_DETECTED',
                    userId: result.userId,
                    sessionId: result.sessionId,
                },
                'Stolen refresh token replay detected; session revoked'
            );
            throw new UnauthorizedError(
                AUTH_ERRORS.TOKEN_REUSE_DETECTED.message,
                AUTH_ERRORS.TOKEN_REUSE_DETECTED.code
            );
        }

        const accessToken = generateAccessToken({
            userId: result.userId,
            email: result.email,
            role: result.role,
            sessionId: result.sessionId,
        });

        return {
            accessToken,
            refreshToken: newRefreshToken,
        };
    }
}