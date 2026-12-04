import { IUserRepository } from '@modules/identity/domain/repositories/user.repository.interface';
import { logger } from '@core/logger/logger';

export interface LogoutUserDTO {
    userId: string;
    sessionId: string;
}

export class LogoutUserUseCase {
    constructor(
        private userRepository: IUserRepository,
        private revokeSessionCache?: (sessionId: string) => Promise<void>
    ) { }

    async execute({ userId, sessionId }: LogoutUserDTO): Promise<void> {
        await this.userRepository.revokeSession(sessionId, userId);

        if (this.revokeSessionCache) {
            try {
                await this.revokeSessionCache(sessionId);
            } catch (err) {
                logger.warn({ err, userId, sessionId }, 'Failed to write revoked session to Redis');
            }
        }
    }
}

