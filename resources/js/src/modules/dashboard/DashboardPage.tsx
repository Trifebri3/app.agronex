import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Bot,
  Calendar,
  ChevronRight,
  CloudOff,
  Cpu,
  Droplets,
  Grid2x2,
  MapPin,
  Plus,
  RefreshCw,
  Sparkles,
  Sprout,
  Star,
  Zap,
} from 'lucide-react';
import { apiRequest } from '@/services/apiClient';
import { readOfflineCache, writeOfflineCache } from '@/offline/db';
import { useOfflineSync } from '@/offline/useOfflineSync';
import { useAuth } from '@/app/AuthContext';
import { ACTIVITY_TYPE_LABELS, GROWTH_STAGE_LABELS } from '@/utils/labels';
import type { CropCycle, DashboardSummary } from '@/types/api';

const CACHE_KEY = 'dashboard_summary_v1';

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 11) {
    return 'Selamat Pagi';
  }
  if (hour < 15) {
    return 'Selamat Siang';
  }
  if (hour < 18) {
    return 'Selamat Sore';
  }
  return 'Selamat Malam';
}

function getCycleProgress(cycle: CropCycle): number | null {
  if (!cycle.expected_harvest_date) {
    return null;
  }
  const start = new Date(cycle.planting_date).getTime();
  const end = new Date(cycle.expected_harvest_date).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) {
    return null;
  }
  const totalDays = Math.max(1, Math.round((end - start) / 86_400_000));
  return Math.min(100, Math.max(4, Math.round((cycle.age_days / totalDays) * 100)));
}

export function DashboardPage() {
  const { auth } = useAuth();
  const { pendingCount, isOnline } = useOfflineSync();

  const { data, isLoading, isRefetching, refetch, error } = useQuery({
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

  const firstName = auth?.user.name.split(' ')[0] ?? 'Petani';

  if (isLoading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-32 bg-emerald-100/60 rounded-3xl" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-24 bg-white rounded-2xl border border-slate-200" />
          ))}
        </div>
        <div className="h-56 bg-white rounded-2xl border border-slate-200" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="bg-white rounded-2xl border border-red-200 p-6 text-sm text-red-700 space-y-3">
        <p>
          Gagal memuat ringkasan dasbor.{' '}
          {isOnline
            ? 'Silakan ketuk tombol muat ulang di bawah.'
            : 'Belum ada data dasbor tersimpan untuk mode offline.'}
        </p>
        <button
          type="button"
          onClick={() => void refetch()}
          className="tap-scale inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Muat Ulang
        </button>
      </div>
    );
  }

  const { metrics, active_crop_cycles, recent_activities } = data;

  return (
    <div className="space-y-5 lg:space-y-6">
      {/* Native Hero Greeting Card — Solid Forest Green */}
      <section className="rounded-3xl bg-[#166534] text-white p-5 sm:p-6 shadow-sm relative overflow-hidden">
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-green-100">
              {getGreeting()}, {firstName}
            </p>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight mt-0.5">
              Ringkasan Operasional TERRA
            </h1>
            <p className="text-xs sm:text-sm text-green-100/95 mt-1">
              {metrics.farms_count} lahan aktif · {metrics.active_crop_cycles_count} siklus tanam berjalan
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void refetch()}
              title="Segarkan Data"
              className="tap-scale w-11 h-11 rounded-2xl bg-white/15 hover:bg-white/25 border border-white/20 flex items-center justify-center cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${isRefetching ? 'animate-spin' : ''}`} />
            </button>
            <Link
              to="/crop-cycles"
              className="tap-scale min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-bold bg-white text-[#14532d] shadow-xs"
            >
              <Plus className="w-4 h-4" />
              Mulai Siklus
            </Link>
          </div>
        </div>

        {/* Mobile & Desktop Quick Action Chips */}
        <div className="relative z-10 mt-4 pt-3.5 border-t border-white/15 grid grid-cols-4 gap-2">
          {[
            { to: '/monitoring', label: 'Sensor IoT', icon: Cpu },
            { to: '/automation', label: 'Otomasi', icon: Droplets },
            { to: '/ai-assistant', label: 'Tanya AI', icon: Bot },
            { to: '/recommendations', label: 'ACRE', icon: Sparkles },
          ].map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              className="tap-scale min-h-[54px] flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-2xl bg-white/14 hover:bg-white/22 text-xs font-bold text-white text-center"
            >
              <Icon className="w-4 h-4" />
              <span className="truncate max-w-full">{label}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* Kartu Sorotan Menu Utama — Solid & Padat */}
      <Link
        to="/field-decision"
        className="tap-scale block native-card rounded-[24px] border-2 border-[#166534] p-4 sm:p-5 hover:bg-[#f7faf8] transition-all"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
          <div className="flex items-start sm:items-center gap-3.5">
            <span className="w-12 h-12 rounded-2xl bg-[#166534] text-white flex items-center justify-center shrink-0">
              <Zap className="w-6 h-6 text-white" />
            </span>
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-[#166534] text-white text-[10px] font-extrabold uppercase tracking-wide">
                <Star className="w-3 h-3 fill-white" /> MENU UTAMA
              </span>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 mt-1">
                Panduan Kerja &amp; Keputusan Kebun Hari Ini
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5 leading-relaxed">
                Langsung lihat takaran gram pupuk, perawatan tanah/air, saran organik &amp; cek 25 titik alat portable.
              </p>
            </div>
          </div>
          <span className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-2xl bg-[#166534] text-white text-xs sm:text-sm font-extrabold shrink-0 self-start sm:self-center">
            Buka Panduan <ArrowRight className="w-4 h-4" />
          </span>
        </div>
      </Link>

      {/* Kartu KPI 2x2 di HP, 4 kolom di Desktop */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Link
          to="/farms"
          className="tap-scale bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs hover:border-emerald-300"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Lahan</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <MapPin className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2.5 text-2xl sm:text-3xl font-extrabold text-slate-900">{metrics.farms_count}</p>
          <p className="mt-0.5 text-[11px] text-slate-500">{metrics.organizations_count} organisasi</p>
        </Link>

        <Link
          to="/farms"
          className="tap-scale bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs hover:border-emerald-300"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Plot / Blok</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <Grid2x2 className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2.5 text-2xl sm:text-3xl font-extrabold text-slate-900">{metrics.plots_count}</p>
          <p className="mt-0.5 text-[11px] text-slate-500">Blok terkelola</p>
        </Link>

        <Link
          to="/crop-cycles"
          className="tap-scale bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs hover:border-emerald-300"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Siklus Aktif</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <Sprout className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2.5 text-2xl sm:text-3xl font-extrabold text-slate-900">{metrics.active_crop_cycles_count}</p>
          <p className="mt-0.5 text-[11px] text-slate-500">Hitung HST otomatis</p>
        </Link>

        <Link
          to="/offline-queue"
          className="tap-scale bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs hover:border-emerald-300"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Observasi 7h</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <Activity className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2.5 text-2xl sm:text-3xl font-extrabold text-slate-900">{metrics.observations_last_7_days}</p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {pendingCount > 0 ? `${pendingCount} antre offline` : 'Semua tersinkron'}
          </p>
        </Link>
      </div>

      {pendingCount > 0 && (
        <Link
          to="/offline-queue"
          className="tap-scale bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 text-amber-900 text-xs sm:text-sm">
            <CloudOff className="w-5 h-5 shrink-0 text-amber-700" />
            <span>
              <strong>{pendingCount} catatan offline</strong> menunggu sinkronisasi ke server.
            </span>
          </div>
          <ChevronRight className="w-4 h-4 text-amber-700 shrink-0" />
        </Link>
      )}

      {/* Konten 2 Kolom */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Siklus Tanam Aktif */}
        <section className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-2xs">
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900">Siklus Tanam Aktif</h2>
              <p className="text-[11px] text-slate-500">Ketuk kartu untuk catat observasi &amp; foto</p>
            </div>
            <Link
              to="/crop-cycles"
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
            >
              Semua <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {active_crop_cycles.length === 0 ? (
            <div className="p-8 text-center">
              <Sprout className="w-9 h-9 text-slate-300 mx-auto" />
              <p className="mt-3 text-sm font-semibold text-slate-700">Belum ada siklus tanam aktif</p>
              <p className="mt-1 text-xs text-slate-500">
                Tambahkan lahan dan plot, lalu mulai siklus tanam untuk melacak umur HST.
              </p>
              <Link
                to="/farms"
                className="tap-scale mt-4 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-emerald-600 text-white"
              >
                Buka Lahan &amp; Plot
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {active_crop_cycles.map((cycle) => {
                const progress = getCycleProgress(cycle);
                return (
                  <Link
                    key={cycle.id}
                    to={`/crop-cycles/${cycle.id}`}
                    className="tap-scale block px-4 sm:px-5 py-4 hover:bg-slate-50/80"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-slate-900 truncate">
                          {cycle.crop?.name ?? 'Tanaman'}
                          {cycle.variety ? ` · ${cycle.variety.variety_name}` : ''}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5 truncate">
                          {cycle.farm?.name} · {cycle.plot?.name} · Tanam {cycle.planting_date}
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 shrink-0">
                        {cycle.age_days} HST
                      </span>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between gap-3">
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-700">
                        {GROWTH_STAGE_LABELS[cycle.growth_stage]}
                      </span>
                      {progress !== null && (
                        <div className="flex items-center gap-2 flex-1 max-w-[160px]">
                          <div className="h-1.5 flex-1 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-emerald-500"
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                          <span className="text-[10px] font-semibold text-slate-500">{progress}%</span>
                        </div>
                      )}
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        {/* Aktivitas Lapangan Terbaru */}
        <section className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-2xs">
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100">
            <h2 className="text-sm sm:text-base font-bold text-slate-900">Aktivitas Terbaru</h2>
            <p className="text-[11px] text-slate-500">Jurnal tindakan lapangan terakhir</p>
          </div>

          {recent_activities.length === 0 ? (
            <div className="p-8 text-center">
              <Calendar className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="mt-2 text-xs text-slate-500">Belum ada aktivitas lapangan tercatat.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {recent_activities.map((activity) => (
                <div key={activity.id} className="px-4 sm:px-5 py-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wide">
                      {ACTIVITY_TYPE_LABELS[activity.activity_type]}
                    </span>
                    <span className="text-[11px] text-slate-400">{activity.activity_date}</span>
                  </div>
                  <p className="text-sm text-slate-800 mt-1 line-clamp-2">{activity.description}</p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {activity.plot ? `${activity.plot.name} · ` : ''}
                    {activity.user?.name ?? 'Anggota'}
                    {activity.recorded_offline ? ' · Tersinkron offline' : ''}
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
