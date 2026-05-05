import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
    await knex.schema.createTable('platform_webhook_dedup', (table) => {
        table.string('event_id', 255).notNullable().primary();
        table.datetime('processed_at').notNullable().defaultTo(knex.fn.now());
    });
}

export async function down(knex: Knex): Promise<void> {
    await knex.schema.dropTableIfExists('platform_webhook_dedup');
}
