import fs from 'fs';
import path from 'path';
import { pool } from '@core/database/connection';
import { logger } from '@core/logger/logger';

const MIGRATIONS_DIR = path.resolve(__dirname, '../../../../docker/postgres/migrations');
const MODULE_ORDER = ['identity', 'clinical'] as const;

async function ensureMigrationsTable(): Promise<void> {
    await pool.query(`
        CREATE TABLE IF NOT EXISTS public.schema_migrations (
            id TEXT PRIMARY KEY,
            applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
    `);
}

async function applyMigration(migrationId: string, filePath: string): Promise<void> {
    const existing = await pool.query('SELECT 1 FROM public.schema_migrations WHERE id = $1', [migrationId]);
    if (existing.rowCount && existing.rowCount > 0) {
        return;
    }

    const sql = fs.readFileSync(filePath, 'utf-8');
    // Support `-- no-transaction` for statements like CREATE INDEX CONCURRENTLY
    const useTransaction = !sql.startsWith('-- no-transaction');
    const client = await pool.connect();

    try {
        if (useTransaction) {
            await client.query('BEGIN');
        }
        await client.query(sql);
        await client.query('INSERT INTO public.schema_migrations (id) VALUES ($1)', [migrationId]);
        if (useTransaction) {
            await client.query('COMMIT');
        }
        logger.info({ migrationId }, 'Migration applied');
    } catch (error) {
        if (useTransaction) {
            await client.query('ROLLBACK');
        }
        throw error;
    } finally {
        client.release();
    }
}

async function runMigrations(): Promise<void> {
    try {
        await ensureMigrationsTable();

        const extensionsFile = path.join(MIGRATIONS_DIR, '000_extensions.sql');
        if (fs.existsSync(extensionsFile)) {
            await applyMigration('000_extensions.sql', extensionsFile);
        }

        for (const moduleName of MODULE_ORDER) {
            const moduleDir = path.join(MIGRATIONS_DIR, moduleName);
            if (!fs.existsSync(moduleDir)) {
                continue;
            }

            const files = fs
                .readdirSync(moduleDir)
                .filter((file) => file.endsWith('.sql'))
                .sort();

            for (const file of files) {
                await applyMigration(`${moduleName}/${file}`, path.join(moduleDir, file));
            }
        }

        logger.info('All migrations are up to date');
    } finally {
        await pool.end();
    }
}

runMigrations().catch((err) => {
    logger.error({ err }, 'Migration failed');
    process.exit(1);
});

