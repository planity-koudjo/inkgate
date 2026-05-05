#!/usr/bin/env node
'use strict';

/**
 * Run as root. Does two things:
 *   1. Runs pending migrations (CREATE TABLE, etc.)
 *   2. Re-grants SELECT/INSERT/UPDATE/DELETE on all platform_* tables to platform_user
 *
 * Usage:
 *   PLATFORM_DB_USER=root PLATFORM_DB_PASSWORD=<root_pw> node platform/scripts/migrate-and-grant.js
 *
 * Env vars read:
 *   PLATFORM_DB_HOST     (default: mysql)
 *   PLATFORM_DB_PORT     (default: 3306)
 *   PLATFORM_DB_USER     must be root (needs DDL + GRANT)
 *   PLATFORM_DB_PASSWORD root password
 *   PLATFORM_DB_NAME     (default: ghost_dev)
 *   PLATFORM_APP_USER    user to grant to (default: platform_user)
 */

const { register } = require('tsx/cjs/api');
register();
const { db } = require('../src/lib/db');

const dbName   = process.env.PLATFORM_DB_NAME   ?? 'ghost_dev';
const appUser  = process.env.PLATFORM_APP_USER  ?? 'platform_user';

async function main() {
    // 1. Migrations
    const [batch, migrations] = await db.migrate.latest();
    if (migrations.length === 0) {
        console.log('[migrate] already up to date');
    } else {
        console.log(`[migrate] batch ${batch} — ${migrations.join(', ')}`);
    }

    // 2. Find all platform_* tables
    const rows = await db.raw('SHOW TABLES LIKE ?', ['platform_%']);
    const tables = rows[0].map((row) => Object.values(row)[0]);

    if (tables.length === 0) {
        console.log('[grant] no platform_* tables found');
        return;
    }

    // 3. Grant on each table
    for (const table of tables) {
        await db.raw(
            `GRANT SELECT, INSERT, UPDATE, DELETE ON \`${dbName}\`.\`${table}\` TO ?@'%'`,
            [appUser],
        );
        console.log(`[grant] ${appUser} → ${table}`);
    }

    await db.raw('FLUSH PRIVILEGES');
    console.log('[grant] done');
}

main()
    .catch((err) => { console.error('[migrate-and-grant] failed:', err); process.exit(1); })
    .finally(() => db.destroy());
