import { openDB, type DBSchema, type IDBPDatabase } from 'idb';

export type OfflineEntityType = 'farm_activity' | 'crop_observation';
export type SyncItemStatus = 'pending' | 'syncing' | 'synced' | 'rejected';

export interface OfflineSyncItem {
  client_uuid: string;
  user_id: string;
  farm_id: string;
  entity_type: OfflineEntityType;
  created_at: string;
  status: SyncItemStatus;
  retries: number;
  error?: string | null;
  server_id?: string | null;
  payload: Record<string, unknown>;
}

interface CacheEntry {
  key: string;
  data: unknown;
  updated_at: string;
}

interface AgronexDbSchema extends DBSchema {
  cache: {
    key: string;
    value: CacheEntry;
  };
  sync_queue: {
    key: string;
    value: OfflineSyncItem;
    indexes: { 'by-status': SyncItemStatus };
  };
}

let dbPromise: Promise<IDBPDatabase<AgronexDbSchema>> | null = null;

function getDb(): Promise<IDBPDatabase<AgronexDbSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<AgronexDbSchema>('agronex-pwa-v1', 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('cache')) {
          db.createObjectStore('cache', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('sync_queue')) {
          const store = db.createObjectStore('sync_queue', { keyPath: 'client_uuid' });
          store.createIndex('by-status', 'status');
        }
      },
    });
  }
  return dbPromise;
}

export function generateClientUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `off-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function writeOfflineCache<T>(key: string, data: T): Promise<void> {
  const db = await getDb();
  await db.put('cache', {
    key,
    data,
    updated_at: new Date().toISOString(),
  });
}

export async function readOfflineCache<T>(key: string): Promise<T | null> {
  const db = await getDb();
  const entry = await db.get('cache', key);
  return entry ? (entry.data as T) : null;
}

export async function enqueueOfflineAction(
  item: Omit<OfflineSyncItem, 'client_uuid' | 'created_at' | 'status' | 'retries'>
): Promise<OfflineSyncItem> {
  const db = await getDb();
  const record: OfflineSyncItem = {
    ...item,
    client_uuid: generateClientUuid(),
    created_at: new Date().toISOString(),
    status: 'pending',
    retries: 0,
    error: null,
  };
  await db.put('sync_queue', record);
  return record;
}

export async function listSyncQueue(): Promise<OfflineSyncItem[]> {
  const db = await getDb();
  const all = await db.getAll('sync_queue');
  return all.sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function updateSyncItem(item: OfflineSyncItem): Promise<void> {
  const db = await getDb();
  await db.put('sync_queue', item);
}

export async function removeSyncItem(clientUuid: string): Promise<void> {
  const db = await getDb();
  await db.delete('sync_queue', clientUuid);
}

export async function clearSyncedItems(): Promise<void> {
  const db = await getDb();
  const synced = await db.getAllFromIndex('sync_queue', 'by-status', 'synced');
  const tx = db.transaction('sync_queue', 'readwrite');
  for (const item of synced) {
    await tx.store.delete(item.client_uuid);
  }
  await tx.done;
}

