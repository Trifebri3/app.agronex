import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ChevronRight, MapPin, Plus, Search } from 'lucide-react';
import { apiRequest, ApiError } from '@/services/apiClient';
import { readOfflineCache, writeOfflineCache } from '@/offline/db';
import { useAuth } from '@/app/AuthContext';
import { BottomSheet } from '@/components/native/BottomSheet';
import { useToast } from '@/components/native/ToastProvider';
import { FARMING_MODE_LABELS } from '@/utils/labels';
import type { Farm, FarmingMode } from '@/types/api';

const FARMS_CACHE_KEY = 'farms_list_v1';

export function FarmsPage() {
  const { auth } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [showSheet, setShowSheet] = useState(false);
  const [search, setSearch] = useState('');
  const [modeFilter, setModeFilter] = useState<'all' | FarmingMode>('all');
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState({
    organization_id: auth?.organizations[0]?.id ?? '',
    name: '',
    location: '',
    area: '',
    area_unit: 'ha',
    elevation: '',
    farming_mode: 'precision' as FarmingMode,
    description: '',
  });

  const { data: farms = [], isLoading } = useQuery({
    queryKey: ['farms'],
    queryFn: async () => {
      try {
        const res = await apiRequest<{ data: Farm[] }>('/farms');
        await writeOfflineCache(FARMS_CACHE_KEY, res.data);
        return res.data;
      } catch (err) {
        if (!navigator.onLine) {
          const cached = await readOfflineCache<Farm[]>(FARMS_CACHE_KEY);
          if (cached) {
            return cached;
          }
        }
        throw err;
      }
    },
  });

  const filteredFarms = useMemo(() => {
    const q = search.trim().toLowerCase();
    return farms.filter((farm) => {
      if (modeFilter !== 'all' && farm.farming_mode !== modeFilter) {
        return false;
      }
      if (q !== '') {
        const matchName = farm.name.toLowerCase().includes(q);
        const matchLoc = (farm.location ?? '').toLowerCase().includes(q);
        return matchName || matchLoc;
      }
      return true;
    });
  }, [farms, modeFilter, search]);

  const createFarm = useMutation({
    mutationFn: async () => {
      const orgId = form.organization_id || auth?.organizations[0]?.id;
      return apiRequest<{ data: Farm }>('/farms', {
        method: 'POST',
        body: {
          organization_id: orgId,
          name: form.name,
          location: form.location || null,
          area: form.area ? Number(form.area) : null,
          area_unit: form.area_unit,
          elevation: form.elevation ? Number(form.elevation) : null,
          farming_mode: form.farming_mode,
          description: form.description || null,
        },
      });
    },
    onSuccess: () => {
      setShowSheet(false);
      setFormError(null);
      setForm({
        organization_id: auth?.organizations[0]?.id ?? '',
        name: '',
        location: '',
        area: '',
        area_unit: 'ha',
        elevation: '',
        farming_mode: 'precision',
        description: '',
      });
      showToast('Lahan baru berhasil ditambahkan.');
      void queryClient.invalidateQueries({ queryKey: ['farms'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
    onError: (err) => {
      setFormError(err instanceof ApiError ? err.message : 'Gagal membuat data lahan.');
    },
  });

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    createFarm.mutate();
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">Lahan &amp; Plot</h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Kelola kebun, plot, bedengan, dan tim lapangan Anda.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowSheet(true)}
          className="tap-scale hidden sm:inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 shadow-xs cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Tambah Lahan
        </button>
      </div>

      {/* Search & Mode Filter Chips */}
      {farms.length > 0 && (
        <div className="space-y-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama kebun atau lokasi..."
              className="w-full rounded-2xl border border-slate-200 bg-white pl-10 pr-4 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/15"
            />
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {(['all', 'precision', 'regen', 'hybrid'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setModeFilter(mode)}
                className={`tap-scale px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border cursor-pointer ${
                  modeFilter === mode
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {mode === 'all' ? 'Semua Mode' : FARMING_MODE_LABELS[mode]}
              </button>
            ))}
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 animate-pulse">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-40 bg-white rounded-2xl border border-slate-200" />
          ))}
        </div>
      ) : farms.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-8 sm:p-10 text-center">
          <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
            <MapPin className="w-7 h-7" />
          </div>
          <h2 className="mt-4 text-base font-bold text-slate-900">Belum ada lahan terdaftar</h2>
          <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
            Tambahkan lahan pertama Anda untuk mulai menata plot, bedengan, siklus tanam, dan catatan lapangan.
          </p>
          <button
            type="button"
            onClick={() => setShowSheet(true)}
            className="tap-scale mt-5 inline-flex items-center gap-1.5 px-5 py-3 rounded-2xl text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Buat Lahan Pertama
          </button>
        </div>
      ) : filteredFarms.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          Tidak ada lahan yang cocok dengan filter pencarian Anda.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
          {filteredFarms.map((farm) => (
            <Link
              key={farm.id}
              to={`/farms/${farm.id}`}
              className="tap-scale group bg-white rounded-2xl border border-slate-200/90 hover:border-emerald-300 shadow-2xs p-4 sm:p-5 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-bold text-base text-slate-900 group-hover:text-emerald-700">
                    {farm.name}
                  </h3>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 shrink-0">
                    {FARMING_MODE_LABELS[farm.farming_mode]}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{farm.location || 'Lokasi belum diisi'}</span>
                </p>
                {farm.description && (
                  <p className="text-xs text-slate-600 mt-2 line-clamp-2">{farm.description}</p>
                )}
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
                <div className="flex items-center gap-3">
                  <span>
                    <strong className="text-slate-900">{farm.plots_count ?? 0}</strong> plot
                  </span>
                  <span>
                    <strong className="text-slate-900">{farm.active_crop_cycles_count ?? 0}</strong> siklus aktif
                  </span>
                  {farm.area !== null && (
                    <span>
                      {farm.area} {farm.area_unit}
                    </span>
                  )}
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-600" />
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* Mobile Floating Action Button (FAB) */}
      <button
        type="button"
        onClick={() => setShowSheet(true)}
        aria-label="Tambah Lahan"
        className="tap-scale sm:hidden fixed right-4 bottom-20 z-20 inline-flex items-center gap-2 px-4 h-12 rounded-full bg-emerald-600 text-white text-sm font-bold shadow-lg shadow-emerald-700/30 cursor-pointer"
      >
        <Plus className="w-5 h-5" />
        <span>Tambah Lahan</span>
      </button>

      {/* Native BottomSheet Tambah Lahan */}
      <BottomSheet
        open={showSheet}
        onClose={() => setShowSheet(false)}
        title="Tambah Lahan Baru"
        subtitle="Lengkapi profil kebun dan mode pertanian"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              {formError}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700">Organisasi</label>
            <select
              required
              value={form.organization_id || auth?.organizations[0]?.id || ''}
              onChange={(e) => setForm({ ...form, organization_id: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white focus:border-emerald-600 focus:outline-none"
            >
              {auth?.organizations.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Nama Lahan / Kebun</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Kebun Lembang Utara"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Lokasi</label>
              <input
                type="text"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                placeholder="Bandung Barat, Jawa Barat"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Mode Pertanian</label>
              <select
                value={form.farming_mode}
                onChange={(e) => setForm({ ...form, farming_mode: e.target.value as FarmingMode })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white focus:border-emerald-600 focus:outline-none"
              >
                {(Object.keys(FARMING_MODE_LABELS) as FarmingMode[]).map((mode) => (
                  <option key={mode} value={mode}>
                    {FARMING_MODE_LABELS[mode]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Luas</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={form.area}
                onChange={(e) => setForm({ ...form, area: e.target.value })}
                placeholder="2.5"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Satuan</label>
              <select
                value={form.area_unit}
                onChange={(e) => setForm({ ...form, area_unit: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2.5 text-sm bg-white focus:border-emerald-600 focus:outline-none"
              >
                <option value="ha">ha</option>
                <option value="m2">m²</option>
                <option value="are">are</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Mdpl</label>
              <input
                type="number"
                step="1"
                value={form.elevation}
                onChange={(e) => setForm({ ...form, elevation: e.target.value })}
                placeholder="1100"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Keterangan Tambahan</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Kondisi tanah, sumber air irigasi, atau catatan topografi..."
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setShowSheet(false)}
              className="tap-scale flex-1 sm:flex-none px-4 py-3 sm:py-2.5 rounded-xl text-sm font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={createFarm.isPending}
              className="tap-scale flex-1 px-4 py-3 sm:py-2.5 rounded-xl text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
            >
              {createFarm.isPending ? 'Menyimpan...' : 'Simpan Lahan'}
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
