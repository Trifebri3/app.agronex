import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { apiRequest, getStoredToken } from '@/services/apiClient';
import {
  clearSyncedItems,
  enqueueOfflineAction,
  listSyncQueue,
  removeSyncItem,
  updateSyncItem,
  type OfflineEntityType,
  type OfflineSyncItem,
} from './db';

interface SyncContextValue {
  isOnline: boolean;
  isSyncing: boolean;
  queue: OfflineSyncItem[];
  pendingCount: number;
  lastSyncedAt: string | null;
  refreshQueue: () => Promise<void>;
  enqueue: (params: {
    user_id: string;
    farm_id: string;
    entity_type: OfflineEntityType;
    payload: Record<string, unknown>;
  }) => Promise<OfflineSyncItem>;
  syncNow: () => Promise<void>;
  deleteItem: (clientUuid: string) => Promise<void>;
  clearSynced: () => Promise<void>;
}

const OfflineSyncContext = createContext<SyncContextValue | null>(null);

interface SyncBatchResponse {
  data: {
    results: Array<{
      client_uuid: string;
      status: 'synced' | 'duplicate' | 'rejected';
      server_id?: string;
      reason?: string;
    }>;
  };
  meta: { processed_at: string };
}

export function OfflineSyncProvider({ children }: { children: ReactNode }) {
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [queue, setQueue] = useState<OfflineSyncItem[]>([]);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const refreshQueue = useCallback(async () => {
    const items = await listSyncQueue();
    setQueue(items);
  }, []);

  const syncNow = useCallback(async () => {
    if (!navigator.onLine || !getStoredToken() || isSyncing) {
      return;
    }

    const currentItems = await listSyncQueue();
    const pending = currentItems.filter((item) => item.status === 'pending');

    if (pending.length === 0) {
      return;
    }

    setIsSyncing(true);
    try {
      for (const item of pending) {
        await updateSyncItem({ ...item, status: 'syncing' });
      }
      await refreshQueue();

      const response = await apiRequest<SyncBatchResponse>('/sync/batch', {
        method: 'POST',
        body: {
          items: pending.map((item) => ({
            client_uuid: item.client_uuid,
            entity_type: item.entity_type,
            farm_id: item.farm_id,
            created_at: item.created_at,
            payload: item.payload,
          })),
        },
      });

      const resultMap = new Map(
        response.data.results.map((result) => [result.client_uuid, result])
      );

      for (const item of pending) {
        const res = resultMap.get(item.client_uuid);
        if (!res) {
          await updateSyncItem({
            ...item,
            status: 'pending',
            retries: item.retries + 1,
          });
          continue;
        }

        if (res.status === 'synced' || res.status === 'duplicate') {
          await updateSyncItem({
            ...item,
            status: 'synced',
            server_id: res.server_id ?? null,
            error: null,
          });
        } else {
          await updateSyncItem({
            ...item,
            status: 'rejected',
            retries: item.retries + 1,
            error: res.reason ?? 'Ditolak oleh validasi server.',
          });
        }
      }

      setLastSyncedAt(response.meta.processed_at);
    } catch (error) {
      for (const item of pending) {
        await updateSyncItem({
          ...item,
          status: 'pending',
          retries: item.retries + 1,
          error: error instanceof Error ? error.message : 'Gangguan jaringan saat proses sinkronisasi.',
        });
      }
    } finally {
      setIsSyncing(false);
      await refreshQueue();
    }
  }, [isSyncing, refreshQueue]);

  useEffect(() => {
    void refreshQueue();
  }, [refreshQueue]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      void syncNow();
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [syncNow]);

  const enqueue = useCallback(
    async (params: {
      user_id: string;
      farm_id: string;
      entity_type: OfflineEntityType;
      payload: Record<string, unknown>;
    }) => {
      const record = await enqueueOfflineAction(params);
      await refreshQueue();
      return record;
    },
    [refreshQueue]
  );

  const deleteItem = useCallback(
    async (clientUuid: string) => {
      await removeSyncItem(clientUuid);
      await refreshQueue();
    },
    [refreshQueue]
  );

  const clearSynced = useCallback(async () => {
    await clearSyncedItems();
    await refreshQueue();
  }, [refreshQueue]);

  const pendingCount = queue.filter((i) => i.status === 'pending' || i.status === 'syncing').length;

  return (
    <OfflineSyncContext.Provider
      value={{
        isOnline,
        isSyncing,
        queue,
        pendingCount,
        lastSyncedAt,
        refreshQueue,
        enqueue,
        syncNow,
        deleteItem,
        clearSynced,
      }}
    >
      {children}
    </OfflineSyncContext.Provider>
  );
}

export function useOfflineSync(): SyncContextValue {
  const ctx = useContext(OfflineSyncContext);
  if (!ctx) {
    throw new Error('useOfflineSync must be used within OfflineSyncProvider');
  }
  return ctx;
}

