import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Calendar,
  CloudOff,
  Grid2x2,
  MapPin,
  Plus,
  Sprout,
} from 'lucide-react';
import { apiRequest } from '@/services/apiClient';
import { readOfflineCache, writeOfflineCache } from '@/offline/db';
import { useOfflineSync } from '@/offline/useOfflineSync';
import { ACTIVITY_TYPE_LABELS, GROWTH_STAGE_LABELS } from '@/utils/labels';
import type { DashboardSummary } from '@/types/api';

const CACHE_KEY = 'dashboard_summary_v1';

export function DashboardPage() {
  const { pendingCount, isOnline } = useOfflineSync();

  const { data, isLoading, error } = useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: async () => {
      try {
        const res = await apiRequest<{ data: DashboardSummary }>('/dashboard/summary');
        await writeOfflineCache(CACHE_KEY, res.data);
        return res.data;
      } catch (err) {
        if (!navigator.onLine) {
          const cached = await readOfflineCache<DashboardSummary>(CACHE_KEY);
          if (cached) {
            return cached;
          }
        }
        throw err;
      }
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-8 w-56 bg-slate-200 rounded-lg" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 bg-white rounded-2xl border border-slate-200" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="bg-white rounded-2xl border border-red-200 p-6 text-sm text-red-700">
        Gagal memuat ringkasan dasbor.{' '}
        {isOnline
          ? 'Silakan muat ulang halaman dan coba lagi.'
          : 'Belum ada data dasbor tersimpan untuk mode offline.'}
      </div>
    );
  }

  const { metrics, active_crop_cycles, recent_activities } = data;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Ringkasan Operasional Lahan</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Pantau lahan, plot, umur tanaman (HST), fase pertumbuhan, dan aktivitas lapangan secara terpadu.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/farms"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
          >
            <Plus className="w-4 h-4 text-emerald-600" />
            Kelola Lahan
          </Link>
          <Link
            to="/crop-cycles"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 shadow-xs"
          >
            <Sprout className="w-4 h-4" />
            Mulai Siklus Tanam
          </Link>
        </div>
      </div>

      {/* Kartu KPI */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Lahan / Kebun</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <MapPin className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">{metrics.farms_count}</p>
          <p className="mt-1 text-xs text-slate-500">Di {metrics.organizations_count} organisasi</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Plot / Blok</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <Grid2x2 className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">{metrics.plots_count}</p>
          <p className="mt-1 text-xs text-slate-500">Blok lahan terkelola</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Siklus Aktif</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <Sprout className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">{metrics.active_crop_cycles_count}</p>
          <p className="mt-1 text-xs text-slate-500">Pelacakan umur tanaman otomatis</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Observasi (7 Hari)</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <Activity className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">{metrics.observations_last_7_days}</p>
          <p className="mt-1 text-xs text-slate-500">
            {pendingCount > 0 ? `${pendingCount} menunggu sinkron offline` : 'Semua catatan tersinkronisasi'}
          </p>
        </div>
      </div>

      {pendingCount > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-amber-900 text-sm">
            <CloudOff className="w-5 h-5 shrink-0" />
            <span>
              Terdapat <strong>{pendingCount}</strong> catatan lapangan offline di perangkat yang menunggu sinkronisasi.
            </span>
          </div>
          <Link
            to="/offline-queue"
            className="text-xs font-semibold text-amber-900 underline underline-offset-2"
          >
            Lihat Antrean Offline
          </Link>
        </div>
      )}

      {/* Konten 2 Kolom */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Siklus Tanam Aktif */}
        <section className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Siklus Tanam Aktif</h2>
              <p className="text-xs text-slate-500">Umur tanaman dihitung otomatis dari tanggal tanam (HST).</p>
            </div>
            <Link
              to="/crop-cycles"
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
            >
              Lihat semua <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {active_crop_cycles.length === 0 ? (
            <div className="p-8 text-center">
              <Sprout className="w-9 h-9 text-slate-300 mx-auto" />
              <p className="mt-3 text-sm font-medium text-slate-700">Belum ada siklus tanam aktif</p>
              <p className="mt-1 text-xs text-slate-500">
                Tambahkan lahan dan plot terlebih dahulu, lalu mulai siklus tanam untuk melacak umur dan observasi.
              </p>
              <Link
                to="/farms"
                className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700"
              >
                Buka Lahan & Plot
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {active_crop_cycles.map((cycle) => (
                <Link
                  key={cycle.id}
                  to={`/crop-cycles/${cycle.id}`}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-4 hover:bg-slate-50/80 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-slate-900">
                        {cycle.crop?.name ?? 'Tanaman'}
                      </span>
                      {cycle.variety && (
                        <span className="text-xs text-slate-500">· {cycle.variety.variety_name}</span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {cycle.farm?.name} · {cycle.plot?.name} · Tanam {cycle.planting_date}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                      {cycle.age_days} HST
                    </span>
                    <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-700">
                      {GROWTH_STAGE_LABELS[cycle.growth_stage]}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Aktivitas Lapangan Terbaru */}
        <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">Aktivitas Lapangan Terbaru</h2>
            <p className="text-xs text-slate-500">Catatan tindakan terbaru di seluruh lahan</p>
          </div>

          {recent_activities.length === 0 ? (
            <div className="p-8 text-center">
              <Calendar className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="mt-2 text-sm text-slate-600">Belum ada aktivitas lapangan tercatat.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {recent_activities.map((activity) => (
                <div key={activity.id} className="px-5 py-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-emerald-700 uppercase tracking-wide">
                      {ACTIVITY_TYPE_LABELS[activity.activity_type]}
                    </span>
                    <span className="text-[11px] text-slate-400">{activity.activity_date}</span>
                  </div>
                  <p className="text-sm text-slate-800 mt-1 line-clamp-2">{activity.description}</p>
                  <p className="text-xs text-slate-500 mt-1">
                    {activity.plot ? `${activity.plot.name} · ` : ''}
                    {activity.user?.name ?? 'Anggota'}
                    {activity.recorded_offline ? ' · Tersinkron dari offline' : ''}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
