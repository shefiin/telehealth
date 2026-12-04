import { User, AuthRecord } from '@modules/identity/domain/entities/user.entity';
import {
    IUserRepository,
    CreateSessionParams,
    RegisterUserParams,
    RotateRefreshTokenParams,
    RotateRefreshTokenResult,
    CreatePasswordResetParams,
    ResetPasswordParams,
    CreateVerificationParams,
} from '@modules/identity/domain/repositories/user.repository.interface';


export interface StoredVerificationToken {
    userId: string;
    hashedToken: string;
    expiresAt: Date;
}

export interface StoredAuthRecord {
    userId: string;
    hashedPassword: string;
    failedAttempts: number;
    lockedUntil: Date | null;
}

export interface StoredRefreshToken {
    userId: string;
    hashedRefreshToken: string;
    expiresAt: Date;
}

export interface StoredOutBoxEvent {
    aggregateType: string;
    aggregateId: string;
    eventType: string;
    payload: {
        email: string;
        firstName: string;
        token: string;
    };
}

export interface StoredSession {
    id: string;
    userId: string;
    revokedAt: Date | null;
}

export interface StoredPasswordReset {
    userId: string;
    hashedToken: string;
    expiresAt: Date;
    usedAt: Date | null;
}

export interface StoredRefreshToken {
    userId: string;
    sessionId: string;
    hashedRefreshToken: string;
    expiresAt: Date;
    isRevoked: boolean;
}

export class InMemoryUserRepository implements IUserRepository {
    public users: User[] = [];
    public tokens: StoredVerificationToken[] = [];
    public authRecords: StoredAuthRecord[] = [];
    public refreshTokens: StoredRefreshToken[] = [];
    public outbox: StoredOutBoxEvent[] = [];
    public sessions: StoredSession[] = [];


    async findByEmail(email: string): Promise<User | null> {
        return this.users.find((u) => u.email === email.toLowerCase()) || null;
    }

    async registerUser(params: RegisterUserParams): Promise<User> {
        const newUser: User = {
            id: 'mock-uuid-' + (this.users.length + 1),
            email: params.userData.email.toLowerCase(),
            role: params.userData.role,
            firstName: params.userData.firstName,
            lastName: params.userData.lastName,
            isEmailVerified: false,
            createdAt: new Date(),
            updatedAt: new Date(),
        };
        this.users.push(newUser);

        this.tokens.push({
            userId: newUser.id,
            hashedToken: params.hashedToken,
            expiresAt: params.verificationExpiresAt,
        });

        this.authRecords.push({
            userId: newUser.id,
            hashedPassword: params.hashedPassword,
            failedAttempts: 0,
            lockedUntil: null,
        });

        this.outbox.push({
            aggregateType: 'USER',
            aggregateId: newUser.id,
            eventType: 'SEND_VERIFICATION_EMAIL',
            payload: {
                email: newUser.email,
                firstName: newUser.firstName,
                token: params.rawToken,
            },
        })

        return newUser;
    }

    async verifyEmail(hashedToken: string): Promise<User | null> {
        const index = this.tokens.findIndex((t) => t.hashedToken === hashedToken);
        if (index === -1) return null;

        const token = this.tokens[index];

        // Check expiration
        if (new Date() > token.expiresAt) {
            this.tokens.splice(index, 1);
            return null;
        }

        const user = this.users.find((u) => u.id === token.userId);
        if (!user) return null;

        user.isEmailVerified = true;
        user.updatedAt = new Date();

        // Prevent replay attacks by deleting used token
        this.tokens.splice(index, 1);

        return user;
    }

    async findAuthByEmail(email: string): Promise<AuthRecord | null> {
        const user = await this.findByEmail(email);
        if (!user) return null;

        const record = this.authRecords.find((r) => r.userId === user.id);
        if (!record) return null;

        return {
            user,
            hashedPassword: record.hashedPassword,
            failedAttempts: record.failedAttempts,
            lockedUntil: record.lockedUntil,
        }
    }

    async incrementFailedLoginAttempts(userId: string): Promise<void> {
        const record = this.authRecords.find((r) => r.userId === userId);
        if (!record) return;
        record.failedAttempts += 1;
        if (record.failedAttempts >= 5) {
            record.lockedUntil = new Date(Date.now() + 15 * 60 * 1000);
        }
    }

    async createSession({ userId, hashedRefreshToken, expiresAt }: CreateSessionParams): Promise<string> {
        const record = this.authRecords.find((r) => r.userId === userId);
        if (record) {
            record.failedAttempts = 0;
            record.lockedUntil = null;
        }
        const sessionId = 'mock-session-' + (this.refreshTokens.length + 1);
        this.sessions.push({ id: sessionId, userId, revokedAt: null });
        this.refreshTokens.push({
            userId,
            sessionId,
            hashedRefreshToken,
            expiresAt,
            isRevoked: false,
        });
        return sessionId;
    }

    async rotateRefreshToken({
        currentHashedToken,
        newHashedToken,
        newExpiresAt,
    }: RotateRefreshTokenParams): Promise<RotateRefreshTokenResult> {
        const token = this.refreshTokens.find((t) => t.hashedRefreshToken === currentHashedToken);
        const session = token ? this.sessions.find((s) => s.id === token.sessionId) : undefined;

        if (!token || !session || session.revokedAt) {
            return { status: 'INVALID_OR_EXPIRED' };
        }

        if (token.isRevoked) {
            session.revokedAt = new Date();
            this.refreshTokens
                .filter((t) => t.sessionId === session.id)
                .forEach((t) => {
                    t.isRevoked = true;
                });
            return { status: 'REUSE_DETECTED', userId: token.userId, sessionId: session.id };
        }

        if (new Date() > token.expiresAt) {
            return { status: 'INVALID_OR_EXPIRED' };
        }

        const user = this.users.find((u) => u.id === token.userId);
        if (!user) {
            return { status: 'INVALID_OR_EXPIRED' };
        }

        token.isRevoked = true;
        this.refreshTokens.push({
            userId: token.userId,
            sessionId: session.id,
            hashedRefreshToken: newHashedToken,
            expiresAt: newExpiresAt,
            isRevoked: false,
        });

        return {
            status: 'ROTATED',
            userId: user.id,
            email: user.email,
            role: user.role,
            sessionId: session.id,
        };
    }

    async revokeSession(sessionId: string, userId: string): Promise<void> {
        const session = this.sessions.find((s) => s.id === sessionId && s.userId === userId);
        if (!session) return;

        if (!session.revokedAt) {
            session.revokedAt = new Date();
        }

        this.refreshTokens
            .filter((t) => t.sessionId === sessionId && t.userId === userId)
            .forEach((t) => {
                t.isRevoked = true;
            });
    }

    public passwordResets: StoredPasswordReset[] = [];

    async createPasswordReset({
        userId,
        email,
        firstName,
        hashedToken,
        rawToken,
        expiresAt,
    }: CreatePasswordResetParams): Promise<void> {
        this.passwordResets = this.passwordResets.filter(
            (r) => !(r.userId === userId && r.usedAt === null)
        );

        this.passwordResets.push({
            userId,
            hashedToken,
            expiresAt,
            usedAt: null,
        });

        this.outbox.push({
            aggregateType: 'USER',
            aggregateId: userId,
            eventType: 'SEND_PASSWORD_RESET_EMAIL',
            payload: {
                email,
                firstName,
                token: rawToken,
            },
        });
    }

    async resetPassword({ hashedToken, newHashedPassword }: ResetPasswordParams): Promise<string | null> {
        const record = this.passwordResets.find((r) => r.hashedToken === hashedToken);
        if (!record || record.usedAt || new Date() > record.expiresAt) {
            return null;
        }

        record.usedAt = new Date();

        const authRecord = this.authRecords.find((a) => a.userId === record.userId);
        if (authRecord) {
            authRecord.hashedPassword = newHashedPassword;
            authRecord.failedAttempts = 0;
            authRecord.lockedUntil = null;
        }

        this.sessions
            .filter((s) => s.userId === record.userId && !s.revokedAt)
            .forEach((s) => {
                s.revokedAt = new Date();
            });

        this.refreshTokens
            .filter((t) => t.userId === record.userId)
            .forEach((t) => {
                t.isRevoked = true;
            });

        return record.userId;
    }

    async revokeAllSessions(userId: string): Promise<string[]> {
        const revokedIds: string[] = [];

        this.sessions
            .filter((s) => s.userId === userId && !s.revokedAt)
            .forEach((s) => {
                s.revokedAt = new Date();
                revokedIds.push(s.id);
            });

        this.refreshTokens
            .filter((t) => t.userId === userId)
            .forEach((t) => {
                t.isRevoked = true;
            });

        return revokedIds;
    }

    async createVerificationToken({
        userId,
        email,
        firstName,
        hashedToken,
        rawToken,
        expiresAt,
    }: CreateVerificationParams): Promise<void> {
        this.tokens = this.tokens.filter((t) => t.userId !== userId);

        this.tokens.push({
            userId,
            hashedToken,
            expiresAt,
        });

        this.outbox.push({
            aggregateType: 'USER',
            aggregateId: userId,
            eventType: 'SEND_VERIFICATION_EMAIL',
            payload: {
                email,
                firstName,
                token: rawToken,
            },
        });
    }
}