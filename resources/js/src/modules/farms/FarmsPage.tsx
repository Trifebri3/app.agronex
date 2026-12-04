import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowRight, MapPin, Plus, X } from 'lucide-react';
import { apiRequest, ApiError } from '@/services/apiClient';
import { readOfflineCache, writeOfflineCache } from '@/offline/db';
import { useAuth } from '@/app/AuthContext';
import { FARMING_MODE_LABELS } from '@/utils/labels';
import type { Farm, FarmingMode } from '@/types/api';

const FARMS_CACHE_KEY = 'farms_list_v1';

export function FarmsPage() {
  const { auth } = useAuth();
  const queryClient = useQueryClient();
  const [showModal, setShowModal] = useState(false);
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
      setShowModal(false);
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
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Lahan & Plot</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Kelola portofolio kebun/lahan beserta plot, bedengan, tim lapangan, dan jurnal aktivitas.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 shadow-xs cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Tambah Lahan
        </button>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 animate-pulse">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-44 bg-white rounded-2xl border border-slate-200" />
          ))}
        </div>
      ) : farms.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
          <MapPin className="w-10 h-10 text-slate-300 mx-auto" />
          <h2 className="mt-3 text-base font-semibold text-slate-900">Belum ada lahan terdaftar</h2>
          <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
            Tambahkan lahan pertama Anda untuk mulai menata plot, bedengan, siklus tanam, dan catatan lapangan.
          </p>
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Buat Lahan Pertama
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {farms.map((farm) => (
            <Link
              key={farm.id}
              to={`/farms/${farm.id}`}
              className="group bg-white rounded-2xl border border-slate-200 hover:border-emerald-300 hover:shadow-sm p-5 flex flex-col justify-between transition-all"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold text-base text-slate-900 group-hover:text-emerald-700">
                    {farm.name}
                  </h3>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 shrink-0">
                    {FARMING_MODE_LABELS[farm.farming_mode]}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  {farm.location || 'Lokasi belum diisi'}
                </p>
                {farm.description && (
                  <p className="text-xs text-slate-600 mt-2 line-clamp-2">{farm.description}</p>
                )}
              </div>

              <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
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
                <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-600" />
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* Modal Tambah Lahan */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Tambah Lahan Baru</h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="p-6 space-y-4">
              {formError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-700">Organisasi</label>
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
                <label className="block text-sm font-medium text-slate-700">Nama Lahan / Kebun</label>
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
                  <label className="block text-sm font-medium text-slate-700">Lokasi</label>
                  <input
                    type="text"
                    value={form.location}
                    onChange={(e) => setForm({ ...form, location: e.target.value })}
                    placeholder="Bandung Barat, Jawa Barat"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">Mode Pertanian</label>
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

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700">Luas</label>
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
                  <label className="block text-sm font-medium text-slate-700">Satuan</label>
                  <select
                    value={form.area_unit}
                    onChange={(e) => setForm({ ...form, area_unit: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white focus:border-emerald-600 focus:outline-none"
                  >
                    <option value="ha">Hektare (ha)</option>
                    <option value="m2">Meter² (m²)</option>
                    <option value="are">Are</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700">Ketinggian (mdpl)</label>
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
                <label className="block text-sm font-medium text-slate-700">Keterangan Tambahan</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Kondisi tanah, sumber air irigasi, atau catatan topografi..."
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={createFarm.isPending}
                  className="px-4 py-2 rounded-xl text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                >
                  {createFarm.isPending ? 'Menyimpan...' : 'Simpan Lahan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
