import { User, UserRole } from '@modules/identity/domain/entities/user.entity';

export interface RegisterDTO {
    email: string;
    password: string;
    firstName: string;
    lastName?: string;
    role: UserRole;
}

export interface RegisterResponseDTO {
    user: User;
    verificationToken: string;
}