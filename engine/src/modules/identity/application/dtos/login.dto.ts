import { User } from "@modules/identity/domain/entities/user.entity";


export interface LoginDTO {
    email: string;
    password: string;
}


export interface LoginResponseDTO {
    user: User;
    accessToken: string;
    refreshToken: string;
}