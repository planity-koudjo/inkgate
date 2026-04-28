import { randomUUID } from 'node:crypto';
import { db } from '../lib/db';

interface PseudoRow {
    id: string;
    member_id: string;
    pseudo: string;
    created_at: Date;
}

export async function getByPseudo(pseudo: string): Promise<PseudoRow | null> {
    const row = await db<PseudoRow>('platform_member_pseudos').where({ pseudo }).first();
    return row ?? null;
}

export async function getByMemberId(memberId: string): Promise<PseudoRow | null> {
    const row = await db<PseudoRow>('platform_member_pseudos').where({ member_id: memberId }).first();
    return row ?? null;
}

export async function insert(memberId: string, pseudo: string): Promise<void> {
    await db('platform_member_pseudos').insert({ id: randomUUID(), member_id: memberId, pseudo });
}

export async function updatePseudo(memberId: string, pseudo: string): Promise<number> {
    return db('platform_member_pseudos').where({ member_id: memberId }).update({ pseudo });
}

export async function deleteByMemberId(memberId: string): Promise<void> {
    await db('platform_member_pseudos').where({ member_id: memberId }).delete();
}
