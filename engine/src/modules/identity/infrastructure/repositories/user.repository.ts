import { pool, query } from '@core/database/connection';
import { AuthRecord, User } from '@modules/identity/domain/entities/user.entity';
import {
    CreateSessionParams,
    IUserRepository,
    RotateRefreshTokenParams,
    RotateRefreshTokenResult
} from '@modules/identity/domain/repositories/user.repository.interface';
import { ConflictError } from '@core/errors/app-error';
import { RegisterUserParams } from '@modules/identity/domain/repositories/user.repository.interface';
import { AUTH_ERRORS } from '@modules/identity/domain/constants/auth-errors';
const PG_UNIQUE_VIOLATION = '23505';


export class UserRepository implements IUserRepository {

    async findByEmail(email: string): Promise<User | null> {
        const result = await query<User>(
            `SELECT id, email, role, 
              first_name AS "firstName", 
              last_name AS "lastName", 
              is_email_verified AS "isEmailVerified",
              created_at AS "createdAt", 
              updated_at AS "updatedAt"
       FROM identity.users 
       WHERE email = $1`,
            [email.toLowerCase()]
        );
        return result.rows[0] || null;
    }

    async registerUser({
        userData,
        hashedPassword,
        hashedToken,
        rawToken,
        verificationExpiresAt,
    }: RegisterUserParams): Promise<User> {
        const client = await pool.connect();

        try {
            await client.query('BEGIN');


            const userInsertQuery = `
        INSERT INTO identity.users (email, role, first_name, last_name, is_email_verified)
        VALUES ($1, $2, $3, $4, FALSE)
        RETURNING id, email, role, 
                  first_name AS "firstName",
                  last_name AS "lastName",
                  is_email_verified AS "isEmailVerified",
                  created_at AS "createdAt",
                  updated_at AS "updatedAt"
      `;

            const userResult = await client.query(userInsertQuery, [
                userData.email.toLowerCase(),
                userData.role,
                userData.firstName,
                userData.lastName || null,
            ]);

            const newUser: User = userResult.rows[0];


            const credentialInsertQuery = `
        INSERT INTO identity.credentials (user_id, password_hash, algorithm)
        VALUES ($1, $2, 'scrypt')
      `;
            await client.query(credentialInsertQuery, [newUser.id, hashedPassword]);

            const verificationInsertQuery = `
        INSERT INTO identity.email_verifications (user_id, token_hash, expires_at)
        VALUES ($1, $2, $3)
      `;
            await client.query(verificationInsertQuery, [
                newUser.id,
                hashedToken,
                verificationExpiresAt,
            ]);

            const outboxInsertQuery = `
                INSERT INTO identity.outbox(aggregate_type, aggregate_id, event_type, payload)
                VALUES ($1, $2, $3, $4)
            `;
            const outboxPayload = JSON.stringify({
                email: newUser.email,
                firstName: newUser.firstName,
                token: rawToken,
            });

            await client.query(outboxInsertQuery, [
                'USER',
                newUser.id,
                'SEND_VERIFICATION_EMAIL',
                outboxPayload
            ]);

            await client.query('COMMIT');

            return newUser;

        } catch (error: any) {
            await client.query('ROLLBACK');

            if (error.code === PG_UNIQUE_VIOLATION) {
                throw new ConflictError(
                    AUTH_ERRORS.EMAIL_ALREADY_EXISTS.message,
                    AUTH_ERRORS.EMAIL_ALREADY_EXISTS.code
                );
            }

            throw error;
        } finally {
            client.release();
        }
    }

    async verifyEmail(hashedToken: string): Promise<User | null> {
        const client = await pool.connect();

        try {
            await client.query('BEGIN');
            const tokenResult = await client.query(
                `SELECT user_id AS "userId", expires_at AS "expiresAt"
                FROM identity.email_verifications
                WHERE token_hash = $1`,
                [hashedToken]
            );

            const verification = tokenResult.rows[0];
            if (!verification) {
                await client.query('ROLLBACK');
                return null;
            }


            const isExpired = new Date() > new Date(verification.expiresAt);
            if (isExpired) {
                await client.query(
                    `DELETE FROM identity.email_verifications
                    WHERE token_hash = $1`,
                    [hashedToken]
                );
                await client.query('COMMIT');
                return null;
            }

            const userResult = await client.query(
                `UPDATE identity.users
                SET is_email_verified = TRUE,
                updated_at = CURRENT_TIMESTAMP
                WHERE id = $1
                RETURNING id, email, role,
                first_name AS "firstName",
                last_name AS "lastName",
                is_email_verified AS "isEmailVerified",
                created_at AS "createdAt",
                updated_at AS "updatedAt"`,
                [verification.userId]

            );

            await client.query(
                `DELETE FROM identity.email_verifications WHERE user_id = $1`,
                [verification.userId]
            );

            await client.query('COMMIT');
            return userResult.rows[0] || null;
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }

    async findAuthByEmail(email: string): Promise<AuthRecord | null> {
        const queryText = `
            SELECT 
                u.id, 
                u.email, 
                u.role, 
                u.first_name AS "firstName", 
                u.last_name AS "lastName", 
                u.is_email_verified AS "isEmailVerified",
                u.created_at AS "createdAt", 
                u.updated_at AS "updatedAt",
                c.password_hash AS "hashedPassword",
                c.failed_attempts AS "failedAttempts",
                c.locked_until AS "lockedUntil"
            FROM identity.users u
            JOIN identity.credentials c ON c.user_id = u.id
            WHERE u.email = $1
        `;

        const result = await query<any>(queryText, [email.toLowerCase()]);
        const row = result.rows[0];
        if (!row) {
            return null;
        }

        return {
            user: {
                id: row.id,
                email: row.email,
                role: row.role,
                firstName: row.firstName,
                lastName: row.lastName,
                isEmailVerified: row.isEmailVerified,
                createdAt: row.createdAt,
                updatedAt: row.updatedAt,
            },
            hashedPassword: row.hashedPassword,
            failedAttempts: row.failedAttempts,
            lockedUntil: row.lockedUntil,
        };
    }

    async incrementFailedLoginAttempts(userId: string): Promise<void> {
        const queryText = `
            UPDATE identity.credentials
            SET 
                failed_attempts = failed_attempts + 1,
                locked_until = CASE 
                    WHEN failed_attempts + 1 >= 5 THEN CURRENT_TIMESTAMP + INTERVAL '15 minutes'
                    ELSE locked_until 
                END
            WHERE user_id = $1
        `;
        await query(queryText, [userId]);
    }

    async createSession({
        userId,
        hashedRefreshToken,
        expiresAt,
        userAgent,
        ipAddress,
    }: CreateSessionParams): Promise<string> {
        const client = await pool.connect();

        try {
            await client.query('BEGIN');

            await client.query(
                `UPDATE identity.credentials 
                 SET failed_attempts = 0, locked_until = NULL 
                 WHERE user_id = $1`,
                [userId]
            );

            const sessionResult = await client.query<{ id: string }>(
                `INSERT INTO identity.sessions (user_id, user_agent, ip_address, expires_at)
                 VALUES ($1, $2, $3, $4)
                 RETURNING id`,
                [userId, userAgent || null, ipAddress || null, expiresAt]
            );

            const sessionId = sessionResult.rows[0].id;

            await client.query(
                `INSERT INTO identity.refresh_tokens (user_id, session_id, token_hash, expires_at)
                 VALUES ($1, $2, $3, $4)`,
                [userId, sessionId, hashedRefreshToken, expiresAt]
            );

            await client.query('COMMIT');
            return sessionId;
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }

    async rotateRefreshToken({
        currentHashedToken,
        newHashedToken,
        newExpiresAt,
    }: RotateRefreshTokenParams): Promise<RotateRefreshTokenResult> {
        const client = await pool.connect();

        try {
            await client.query('BEGIN');

            const tokenResult = await client.query<{
                id: string;
                userId: string;
                sessionId: string;
                expiresAt: Date;
                isRevoked: boolean;
                sessionRevokedAt: Date | null;
                email: string;
                role: User['role'];
            }>(
                `SELECT
                    rt.id,
                    rt.user_id AS "userId",
                    rt.session_id AS "sessionId",
                    rt.expires_at AS "expiresAt",
                    rt.is_revoked AS "isRevoked",
                    s.revoked_at AS "sessionRevokedAt",
                    u.email,
                    u.role
                 FROM identity.refresh_tokens rt
                 JOIN identity.sessions s ON s.id = rt.session_id
                 JOIN identity.users u ON u.id = rt.user_id
                 WHERE rt.token_hash = $1
                 FOR UPDATE OF rt`,
                [currentHashedToken]
            );

            const record = tokenResult.rows[0];
            if (!record || record.sessionRevokedAt) {
                await client.query('ROLLBACK');
                return { status: 'INVALID_OR_EXPIRED' };
            }

            if (record.isRevoked) {
                await client.query(
                    `UPDATE identity.sessions
                     SET revoked_at = CURRENT_TIMESTAMP
                     WHERE id = $1`,
                    [record.sessionId]
                );
                await client.query(
                    `UPDATE identity.refresh_tokens
                     SET is_revoked = TRUE, revoked_at = CURRENT_TIMESTAMP
                     WHERE session_id = $1 AND is_revoked = FALSE`,
                    [record.sessionId]
                );
                await client.query('COMMIT');
                return {
                    status: 'REUSE_DETECTED',
                    userId: record.userId,
                    sessionId: record.sessionId,
                };
            }

            if (new Date() > new Date(record.expiresAt)) {
                await client.query('ROLLBACK');
                return { status: 'INVALID_OR_EXPIRED' };
            }

            await client.query(
                `UPDATE identity.refresh_tokens
                 SET is_revoked = TRUE, revoked_at = CURRENT_TIMESTAMP
                 WHERE id = $1`,
                [record.id]
            );

            await client.query(
                `INSERT INTO identity.refresh_tokens (user_id, session_id, token_hash, expires_at)
                 VALUES ($1, $2, $3, $4)`,
                [record.userId, record.sessionId, newHashedToken, newExpiresAt]
            );

            await client.query(
                `UPDATE identity.sessions
                 SET last_used_at = CURRENT_TIMESTAMP
                 WHERE id = $1`,
                [record.sessionId]
            );

            await client.query('COMMIT');

            return {
                status: 'ROTATED',
                userId: record.userId,
                email: record.email,
                role: record.role,
                sessionId: record.sessionId,
            };

        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }
}

