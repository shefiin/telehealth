import { IUserRepository } from '@modules/identity/domain/repositories/user.repository.interface';
import { logger } from '@core/logger/logger';

export interface LogoutAllDTO {
    userId: string;
}

export class LogoutAllUseCase {
    constructor(
        private userRepository: IUserRepository,
        private revokeSessionsCache?: (sessionIds: string[]) => Promise<void>
    ) { }

    async execute({ userId }: LogoutAllDTO): Promise<void> {
        const revokedSessionIds = await this.userRepository.revokeAllSessions(userId);

        if (this.revokeSessionsCache && revokedSessionIds.length > 0) {
            try {
                await this.revokeSessionsCache(revokedSessionIds);
            } catch (err) {
                logger.warn({ err, userId, count: revokedSessionIds.length }, 'Failed to write revoked sessions to Redis');
            }
        }
    }
}

