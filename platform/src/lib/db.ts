import knex, { type Knex } from 'knex';
import path from 'node:path';

const migrationsDir = path.join(__dirname, '..', '..', 'migrations');

export const db: Knex = knex({
    client: 'mysql2',
    connection: {
        host:     process.env.PLATFORM_DB_HOST     ?? 'mysql',
        port:     Number(process.env.PLATFORM_DB_PORT ?? '3306'),
        user:     process.env.PLATFORM_DB_USER     ?? 'root',
        password: process.env.PLATFORM_DB_PASSWORD ?? 'root',
        database: process.env.PLATFORM_DB_NAME     ?? 'ghost_dev',
    },
    migrations: {
        directory:      migrationsDir,
        loadExtensions: ['.ts'],
    },
});
