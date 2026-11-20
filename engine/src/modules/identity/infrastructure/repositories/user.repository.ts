import { pool, query } from '@core/database/connection';
import { User, CreateUserData } from '@modules/identity/domain/entities/user.entity';
import { IUserRepository } from '@modules/identity/domain/repositories/user.repository.interface';

export class UserRepository implements IUserRepository {
    async findByEmail(email: string): Promise<User | null> {
        const res = await query<any>(
            `SELECT id, email, role, 
                    first_name AS "firstName", 
                    last_name AS "lastName", 
                    created_at AS "createdAt", 
                    updated_at AS "updatedAt"
            FROM identity.users 
            WHERE email = $1`,
            [email.toLowerCase()]
        );
        return res.rows[0] || null;
    }

    async createWithCredentials(
        userData: CreateUserData,
        passwordHash: string
    ): Promise<User> {

        const client = await pool.connect();

        try {
            await client.query('BEGIN');

            const userInsertQuery = `
            INSERT INTO identity.users 
            (
                email, role,
                first_name,
                last_name
            )
            VALUES ($1, $2, $3, $4)
            RETURNING id, email, role, 
                        first_name AS "firstName",
                        last_name AS "lastName",
                        created_at AS "createdAt",
                        updated_at AS "updatedAt"
            `;

            const userRes = await client.query(userInsertQuery, [
                userData.email.toLowerCase(),
                userData.role,
                userData.firstName,
                userData.lastName,
            ]);

            const newUser: User = userRes.rows[0];

            const credentialInsertQuery = `
                INSERT INTO identity.credentials 
                (user_id, password_hash, algorithm)
                VALUES ($1, $2, 'scrypt')
            `;

            await client.query(credentialInsertQuery, [newUser.id, passwordHash]);

            await client.query('COMMIT');

            return newUser;
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            // CRITICAL: Always release the client back to the pool
            client.release();
        }
    }
}