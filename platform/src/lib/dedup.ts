const store = new Map<string, number>();
const TTL = 86_400_000; // 24h

export function isProcessed(id: string): boolean {
    return store.has(id);
}

export function markProcessed(id: string): void {
    store.set(id, Date.now());
    setTimeout(() => store.delete(id), TTL);
}
