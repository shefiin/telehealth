import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken, AccessTokenPayload } from '@core/security/jwt';
import { UnauthorizedError, ForbiddenError } from '@core/errors/app-error';
import { redis } from '@core/database/redis';
import { logger } from '@core/logger/logger';
import { UserRole } from '@modules/identity/domain/entities/user.entity';

declare global {
    namespace Express {
        interface Request {
            user?: AccessTokenPayload;
        }
    }
}

export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return next(new UnauthorizedError('Authentication required', 'AUTH_REQUIRED'));
        }

        const token = authHeader.slice(7).trim();
        let payload: AccessTokenPayload;

        try {
            payload = verifyAccessToken(token);
        } catch {
            return next(new UnauthorizedError('Invalid or expired access token', 'INVALID_ACCESS_TOKEN'));
        }

        try {
            const isRevoked = await redis.get(`revoked_session:${payload.sessionId}`);
            if (isRevoked) {
                return next(new UnauthorizedError('Session has been revoked', 'SESSION_REVOKED'));
            }
        } catch (err) {
            logger.warn({ err, sessionId: payload.sessionId }, 'Redis session-revocation check failed; failing open');
        }

        req.user = payload;
        next();
    } catch (error) {
        next(error);
    }
}

export function authorize(...allowedRoles: UserRole[]) {
    return (req: Request, _res: Response, next: NextFunction): void => {
        if (!req.user) {
            return next(new UnauthorizedError('Authentication required', 'AUTH_REQUIRED'));
        }
        if (!allowedRoles.includes(req.user.role)) {
            return next(new ForbiddenError('Insufficient permissions', 'FORBIDDEN'));
        }
        next();
    };
}

