import { hashPassword } from '@core/security/password';
import { ConflictError } from '@core/errors/app-error';
import { User } from '@modules/identity/domain/entities/user.entity';
import { IUserRepository } from '@modules/identity/domain/repositories/user.repository.interface';
import { RegisterDTO } from '@modules/identity/application/dtos/register.dto';


export class RegisterUserUseCase {
    constructor(
        private userRepository: IUserRepository
    ) { }

    async execute(dto: RegisterDTO): Promise<User> {
        const existingUser = await this.userRepository.findByEmail(dto.email);
        if (existingUser) {
            throw new ConflictError('A user with this email address already exists');
        }
        const passwordHash = await hashPassword(dto.password);
        const newUser = await this.userRepository.createWithCredentials(
            {
                email: dto.email,
                role: dto.role,
                firstName: dto.firstName,
                lastName: dto.lastName,
            },
            passwordHash
        );
        return newUser;
    }

}