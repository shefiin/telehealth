import jwt, { SignOptions } from "jsonwebtoken";
import { UserRole } from '@modules/identity/domain/entities/user.entity';

export interface AccessTokenPayload {
    userId: string;
    email: string;
    role: UserRole;
    sessionId: string;
}

export function generateAccessToken(payload: AccessTokenPayload): string {
    const secret = process.env.JWT_SECRET || 'telehealth_jwt_default_secret_key';
    const expiresIn = (process.env.JWT_EXPIRES_IN || '15m') as SignOptions['expiresIn'];
    return jwt.sign(payload, secret, { expiresIn });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
    const secret = process.env.JWT_SECRET || 'telehealth_jwt_default_secret_key';
    return jwt.verify(token, secret) as AccessTokenPayload;
}