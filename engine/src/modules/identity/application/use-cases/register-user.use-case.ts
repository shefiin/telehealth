import { hashPassword } from '@core/security/password';
import { ConflictError } from '@core/errors/app-error';
import { User } from '@modules/identity/domain/entities/user.entity';
import { IUserRepository } from '@modules/identity/domain/repositories/user.repository.interface';
import { RegisterDTO } from '@modules/identity/application/dtos/register.dto';
import { generateVerificationToken } from '@core/security/token';
import { AUTH_ERRORS } from '@modules/identity/domain/constants/auth-errors';


export interface RegisterUserResult {
    user: User;
    verificationToken: string;
}

export class RegisterUserUseCase {
    constructor(
        private userRepository: IUserRepository
    ) { }

    async execute(dto: RegisterDTO): Promise<RegisterUserResult> {
        const existingUser = await this.userRepository.findByEmail(dto.email);
        if (existingUser) {
            throw new ConflictError(
                AUTH_ERRORS.EMAIL_ALREADY_EXISTS.message,
                AUTH_ERRORS.EMAIL_ALREADY_EXISTS.code
            );
        }

        const hashedPassword = await hashPassword(dto.password);
        const { rawToken, hashedToken: hashedVerificationToken } = generateVerificationToken();
        const verificationExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

        const newUser = await this.userRepository.registerUser({
            userData: {
                email: dto.email,
                role: dto.role,
                firstName: dto.firstName,
                lastName: dto.lastName,
            },
            hashedPassword,
            rawVerificationToken: rawToken,
            hashedVerificationToken,
            verificationExpiresAt,
        });

        return {
            user: newUser,
            verificationToken: rawToken,
        };
    }
}