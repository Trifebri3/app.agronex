import { CheckCircle2, CloudOff, RefreshCw, ShieldAlert, Trash2 } from 'lucide-react';
import { useOfflineSync } from '@/offline/useOfflineSync';
import { useToast } from '@/components/native/ToastProvider';
import { OFFLINE_ENTITY_LABELS, SYNC_STATUS_LABELS } from '@/utils/labels';

export function OfflineQueuePage() {
  const { showToast } = useToast();
  const { isOnline, isSyncing, queue, pendingCount, lastSyncedAt, syncNow, deleteItem, clearSynced } =
    useOfflineSync();

  const handleSync = async () => {
    await syncNow();
    showToast('Proses sinkronisasi antrean selesai.');
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">Antrean Offline</h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Catatan observasi dan aktivitas yang disimpan di perangkat saat tanpa sinyal.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void clearSynced()}
            className="tap-scale flex-1 sm:flex-none px-3.5 py-2.5 rounded-xl text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Bersihkan Tersinkron
          </button>
          <button
            type="button"
            disabled={!isOnline || isSyncing || pendingCount === 0}
            onClick={() => void handleSync()}
            className="tap-scale flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
            {isSyncing ? 'Sinkron...' : `Sinkronkan (${pendingCount})`}
          </button>
        </div>
      </div>

      <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 text-xs text-emerald-900 flex items-start gap-3">
        <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0 text-emerald-700" />
        <p>
          <strong>Kebijakan Keamanan Offline:</strong> Hanya observasi tanaman dan aktivitas lapangan yang dapat
          diantrekan saat offline. Perintah aktuator/irigasi real-time dan rekomendasi AI selalu memerlukan koneksi
          langsung beserta otorisasi dan pemeriksaan keselamatan.
          {lastSyncedAt && ` Terakhir disinkronkan: ${new Date(lastSyncedAt).toLocaleString('id-ID')}.`}
        </p>
      </div>

      {queue.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center">
          <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
          <h2 className="mt-3 text-base font-bold text-slate-900">Antrean offline kosong</h2>
          <p className="mt-1 text-sm text-slate-500">
            Seluruh catatan lapangan sudah tersinkronisasi ke server Platform TERRA.
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200/90 divide-y divide-slate-100 shadow-2xs">
          {queue.map((item) => (
            <div key={item.client_uuid} className="p-4 flex items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <CloudOff className="w-4 h-4 text-slate-400 shrink-0" />
                  <span className="text-xs font-bold uppercase text-slate-800">
                    {OFFLINE_ENTITY_LABELS[item.entity_type] ?? item.entity_type}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                      item.status === 'synced'
                        ? 'bg-emerald-50 text-emerald-700'
                        : item.status === 'rejected'
                          ? 'bg-red-50 text-red-700'
                          : 'bg-amber-50 text-amber-800'
                    }`}
                  >
                    {SYNC_STATUS_LABELS[item.status] ?? item.status}
                  </span>
                </div>
                <p className="text-[11px] font-mono text-slate-500 truncate">ID: {item.client_uuid}</p>
                <p className="text-[11px] text-slate-500">
                  {new Date(item.created_at).toLocaleString('id-ID')} · Ulang: {item.retries}
                </p>
                {item.error && <p className="text-xs text-red-600">{item.error}</p>}
              </div>
              <button
                type="button"
                onClick={() => void deleteItem(item.client_uuid)}
                className="tap-scale p-2.5 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer shrink-0"
                title="Hapus dari antrean"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
