import { Pool } from 'pg';
import { NewUser, UserRepository } from '../../../core/application/ports/out/AuthPorts';
import { User } from '../../../core/domain/entities/User';
import { EmailTakenError, InvalidInputError } from '../../../core/domain/errors/errors';

const COLUMNS = 'id, email, password_hash AS "passwordHash", role, manager_id AS "managerId"';

export class PostgresUserRepository implements UserRepository {
    private pool: Pool;

    constructor(connectionString: string) {
        this.pool = new Pool({ connectionString, max: 3 });
    }

    async findByEmail(email: string): Promise<User | null> {
        const { rows } = await this.pool.query(`SELECT ${COLUMNS} FROM users WHERE email = $1`, [email]);
        return rows[0] ?? null;
    }

    async create({ email, passwordHash, role, managerId }: NewUser): Promise<User> {
        try {
            const { rows } = await this.pool.query(
                `INSERT INTO users (email, password_hash, role, manager_id) VALUES ($1, $2, $3, $4) RETURNING ${COLUMNS}`,
                [email, passwordHash, role, managerId]
            );
            return rows[0];
        } catch (error: any) {
            // PostgreSQL error codes: unique and foreign key violations.
            if (error.code === '23505') throw new EmailTakenError();
            if (error.code === '23503') throw new InvalidInputError('This managerId does not exist');
            throw error;
        }
    }

    async close(): Promise<void> {
        await this.pool.end();
    }
}
