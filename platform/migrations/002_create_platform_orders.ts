import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
    await knex.schema.createTable('platform_orders', (table) => {
        table.string('id', 36).notNullable().primary();
        table.string('payment_id', 255).notNullable().unique();
        table.string('payment_provider', 20).notNullable();
        table.string('fulfillment_provider', 20).notNullable();
        table.string('external_order_id', 255).nullable();
        table.string('status', 30).notNullable().defaultTo('pending_payment');
        table.integer('amount_eur_cents').unsigned().notNullable();
        table.string('email', 320).notNullable();
        table.json('metadata').notNullable();
        table.datetime('created_at').notNullable().defaultTo(knex.fn.now());
        table.datetime('updated_at').notNullable().defaultTo(knex.fn.now());
        table.unique(['fulfillment_provider', 'external_order_id']);
    });
}

export async function down(knex: Knex): Promise<void> {
    await knex.schema.dropTableIfExists('platform_orders');
}
