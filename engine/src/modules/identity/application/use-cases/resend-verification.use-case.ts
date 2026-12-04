import { IUserRepository } from '@modules/identity/domain/repositories/user.repository.interface';
import { generateVerificationToken } from '@core/security/token';

export interface ResendVerificationDTO {
    email: string;
}

const VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;

export class ResendVerificationUseCase {
    constructor(private userRepository: IUserRepository) { }

    async execute(dto: ResendVerificationDTO): Promise<void> {
        const user = await this.userRepository.findByEmail(dto.email.toLowerCase());
        if (!user || user.isEmailVerified) {
            return;
        }

        const { rawToken, hashedToken } = generateVerificationToken();
        const expiresAt = new Date(Date.now() + VERIFICATION_TTL_MS);

        await this.userRepository.createVerificationToken({
            userId: user.id,
            email: user.email,
            firstName: user.firstName,
            hashedToken,
            rawToken,
            expiresAt,
        });
    }
}

