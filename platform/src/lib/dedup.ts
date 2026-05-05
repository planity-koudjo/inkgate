import { db } from './db';

export async function claimEvent(id: string): Promise<boolean> {
    const result = await db.raw(
        'INSERT IGNORE INTO platform_webhook_dedup (event_id) VALUES (?)',
        [id],
    );
    return (result[0] as { affectedRows: number }).affectedRows === 1;
}
