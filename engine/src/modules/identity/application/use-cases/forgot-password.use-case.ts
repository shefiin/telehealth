import { IUserRepository } from '@modules/identity/domain/repositories/user.repository.interface';
import { generateVerificationToken } from '@core/security/token';

export interface ForgotPasswordDTO {
    email: string;
}

const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;

export class ForgotPasswordUseCase {
    constructor(private userRepository: IUserRepository) { }

    async execute(dto: ForgotPasswordDTO): Promise<void> {
        const user = await this.userRepository.findByEmail(dto.email.toLowerCase());
        if (!user) {
            return;
        }

        const { rawToken, hashedToken } = generateVerificationToken();
        const expiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MS);

        await this.userRepository.createPasswordReset({
            userId: user.id,
            email: user.email,
            firstName: user.firstName,
            hashedToken,
            rawToken,
            expiresAt,
        });
    }
}

