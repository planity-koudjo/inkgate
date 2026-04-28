#!/usr/bin/env node
'use strict';
const { register } = require('tsx/cjs/api');
register();
const { db } = require('../src/lib/db');

async function main() {
    try {
        const [batch, migrations] = await db.migrate.latest();
        if (migrations.length === 0) {
            console.log('[platform] migrations: already up to date');
        } else {
            console.log(`[platform] migrations: ran batch ${batch} — ${migrations.join(', ')}`);
        }
    } catch (err) {
        console.error('[platform] migration failed:', err);
        process.exit(1);
    } finally {
        await db.destroy();
    }
}

main();
