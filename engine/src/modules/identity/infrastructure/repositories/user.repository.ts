import { pool, query } from '@core/database/connection';
import { AuthRecord, User } from '@modules/identity/domain/entities/user.entity';
import { IUserRepository } from '@modules/identity/domain/repositories/user.repository.interface';
import { ConflictError } from '@core/errors/app-error';
import { RegisterUserParams } from '@modules/identity/domain/repositories/user.repository.interface';
import { AUTH_ERRORS } from '@modules/identity/domain/constants/auth-errors';
const PG_UNIQUE_VIOLATION = '23505';


export class UserRepository implements IUserRepository {

    async findByEmail(email: string): Promise<User | null> {
        const res = await query<any>(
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
        return res.rows[0] || null;
    }

    async registerUser({
        userData,
        hashedPassword,
        rawVerificationToken,
        hashedVerificationToken,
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

            const userRes = await client.query(userInsertQuery, [
                userData.email.toLowerCase(),
                userData.role,
                userData.firstName,
                userData.lastName || null,
            ]);

            const newUser: User = userRes.rows[0];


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
                hashedVerificationToken,
                verificationExpiresAt,
            ]);

            const outboxInsertQuery = `
                INSERT INTO identity.outbox(aggregate_type, aggregate_id, event_type, payload)
                VALUES ($1, $2, $3, $4)
            `;
            const outboxPayload = JSON.stringify({
                email: newUser.email,
                firstName: newUser.firstName,
                token: rawVerificationToken,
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

    async verifyEmail(tokenHash: string): Promise<User | null> {
        const client = await pool.connect();

        try {
            await client.query('BEGIN');
            const tokenResult = await client.query(
                `SELECT user_id AS "userId", expires_at AS "expiresAt"
                FROM identity.email_verifications
                WHERE token_hash = $1`,
                [tokenHash]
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
                    [tokenHash]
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

    async createSession(
        userId: string,
        hashedRefreshToken: string,
        expiresAt: Date
    ): Promise<void> {
        const client = await pool.connect();

        try {
            await client.query('BEGIN');

            // 1. Reset lockout counters on success
            await client.query(
                `UPDATE identity.credentials 
                 SET failed_attempts = 0, locked_until = NULL 
                 WHERE user_id = $1`,
                [userId]
            );

            // 2. Save the active refresh token session
            await client.query(
                `INSERT INTO identity.refresh_tokens (user_id, token_hash, expires_at)
                 VALUES ($1, $2, $3)`,
                [userId, hashedRefreshToken, expiresAt]
            );

            await client.query('COMMIT');
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }
}

