import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
    await knex.schema.createTable('platform_member_pseudos', (table) => {
        table.string('id', 36).notNullable().primary();
        table.string('member_id', 24).notNullable().unique();
        table.string('pseudo', 30).notNullable().unique();
        table.datetime('created_at').notNullable().defaultTo(knex.fn.now());
    });
}

export async function down(knex: Knex): Promise<void> {
    await knex.schema.dropTableIfExists('platform_member_pseudos');
}
