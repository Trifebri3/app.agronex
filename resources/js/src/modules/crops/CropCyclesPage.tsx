import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowRight, Plus, Sprout, X } from 'lucide-react';
import { apiRequest, ApiError } from '@/services/apiClient';
import { readOfflineCache, writeOfflineCache } from '@/offline/db';
import { CYCLE_STATUS_LABELS, GROWTH_STAGE_LABELS } from '@/utils/labels';
import type { Crop, CropCycle, Farm, GrowthStage, Plot } from '@/types/api';

const CYCLES_CACHE_KEY = 'crop_cycles_list_v1';

export function CropCyclesPage() {
  const queryClient = useQueryClient();
  const [showModal, setShowModal] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState({
    farm_id: '',
    plot_id: '',
    bed_id: '',
    crop_id: '',
    variety_id: '',
    planting_date: new Date().toISOString().slice(0, 10),
    initial_population: '',
    growth_stage: 'seedling' as GrowthStage,
    notes: '',
  });

  const { data: cycles = [], isLoading } = useQuery({
    queryKey: ['crop-cycles'],
    queryFn: async () => {
      try {
        const res = await apiRequest<{ data: CropCycle[] }>('/crop-cycles');
        await writeOfflineCache(CYCLES_CACHE_KEY, res.data);
        return res.data;
      } catch (err) {
        if (!navigator.onLine) {
          const cached = await readOfflineCache<CropCycle[]>(CYCLES_CACHE_KEY);
          if (cached) {
            return cached;
          }
        }
        throw err;
      }
    },
  });

  const { data: farms = [] } = useQuery({
    queryKey: ['farms'],
    queryFn: async () => (await apiRequest<{ data: Farm[] }>('/farms')).data,
    enabled: showModal,
  });

  const { data: plots = [] } = useQuery({
    queryKey: ['farm-plots', form.farm_id],
    queryFn: async () => (await apiRequest<{ data: Plot[] }>(`/farms/${form.farm_id}/plots`)).data,
    enabled: showModal && Boolean(form.farm_id),
  });

  const { data: crops = [] } = useQuery({
    queryKey: ['crops'],
    queryFn: async () => (await apiRequest<{ data: Crop[] }>('/crops')).data,
    enabled: showModal,
  });

  const selectedPlot = plots.find((p) => p.id === form.plot_id);
  const selectedCrop = crops.find((c) => c.id === form.crop_id);

  const createCycle = useMutation({
    mutationFn: () =>
      apiRequest<{ data: CropCycle }>('/crop-cycles', {
        method: 'POST',
        body: {
          farm_id: form.farm_id,
          plot_id: form.plot_id,
          bed_id: form.bed_id || null,
          crop_id: form.crop_id,
          variety_id: form.variety_id || null,
          planting_date: form.planting_date,
          initial_population: form.initial_population ? Number(form.initial_population) : null,
          growth_stage: form.growth_stage,
          notes: form.notes || null,
        },
      }),
    onSuccess: () => {
      setShowModal(false);
      setFormError(null);
      setForm({
        farm_id: '',
        plot_id: '',
        bed_id: '',
        crop_id: '',
        variety_id: '',
        planting_date: new Date().toISOString().slice(0, 10),
        initial_population: '',
        growth_stage: 'seedling',
        notes: '',
      });
      void queryClient.invalidateQueries({ queryKey: ['crop-cycles'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
    onError: (err) => {
      setFormError(err instanceof ApiError ? err.message : 'Gagal memulai siklus tanam baru.');
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    createCycle.mutate();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Siklus Tanam</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Pantau tanggal tanam, umur tanaman otomatis (HST), fase pertumbuhan independen, observasi, dan foto tanaman.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 shadow-xs cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Mulai Siklus Tanam
        </button>
      </div>

      {isLoading ? (
        <div className="space-y-3 animate-pulse">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-24 bg-white rounded-2xl border border-slate-200" />
          ))}
        </div>
      ) : cycles.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
          <Sprout className="w-10 h-10 text-slate-300 mx-auto" />
          <h2 className="mt-3 text-base font-semibold text-slate-900">Belum ada siklus tanam</h2>
          <p className="mt-1 text-sm text-slate-500">
            Mulai siklus tanam pada plot yang sudah dibuat agar umur tanaman (HST) dihitung otomatis dari tanggal tanam.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {cycles.map((cycle) => (
            <Link
              key={cycle.id}
              to={`/crop-cycles/${cycle.id}`}
              className="group bg-white rounded-2xl border border-slate-200 hover:border-emerald-300 hover:shadow-sm p-5 transition-all flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-base text-slate-900 group-hover:text-emerald-700">
                      {cycle.crop?.name}
                      {cycle.variety ? ` · ${cycle.variety.variety_name}` : ''}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {cycle.farm?.name} · {cycle.plot?.name}
                      {cycle.bed ? ` · ${cycle.bed.name}` : ''}
                    </p>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 shrink-0">
                    {cycle.age_days} HST
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap gap-2 text-xs">
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-medium">
                    Fase: {GROWTH_STAGE_LABELS[cycle.growth_stage]}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">
                    {CYCLE_STATUS_LABELS[cycle.status]}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-slate-50 text-slate-600 border border-slate-200">
                    Tanam: {cycle.planting_date}
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                <span>
                  {cycle.observations_count ?? 0} observasi · {cycle.photos_count ?? 0} foto
                </span>
                <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-600" />
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* Modal Mulai Siklus Tanam */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Mulai Siklus Tanam Baru</h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {formError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">{formError}</div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Lahan / Kebun</label>
                  <select
                    required
                    value={form.farm_id}
                    onChange={(e) => setForm({ ...form, farm_id: e.target.value, plot_id: '', bed_id: '' })}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="">Pilih lahan...</option>
                    {farms.map((f) => (
                      <option key={f.id} value={f.id}>{f.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Plot / Blok</label>
                  <select
                    required
                    disabled={!form.farm_id}
                    value={form.plot_id}
                    onChange={(e) => setForm({ ...form, plot_id: e.target.value, bed_id: '' })}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white disabled:bg-slate-100"
                  >
                    <option value="">Pilih plot...</option>
                    {plots.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              {(selectedPlot?.beds?.length ?? 0) > 0 && (
                <div>
                  <label className="block text-xs font-medium text-slate-700">Bedengan (opsional)</label>
                  <select
                    value={form.bed_id}
                    onChange={(e) => setForm({ ...form, bed_id: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="">Seluruh Plot</option>
                    {selectedPlot?.beds?.map((b) => (
                      <option key={b.id} value={b.id}>{b.name}</option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Jenis Tanaman</label>
                  <select
                    required
                    value={form.crop_id}
                    onChange={(e) => setForm({ ...form, crop_id: e.target.value, variety_id: '' })}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="">Pilih tanaman...</option>
                    {crops.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Varietas (opsional)</label>
                  <select
                    disabled={!form.crop_id}
                    value={form.variety_id}
                    onChange={(e) => setForm({ ...form, variety_id: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white disabled:bg-slate-100"
                  >
                    <option value="">Standar / Tidak ditentukan</option>
                    {(selectedCrop?.varieties ?? []).map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.variety_name} {v.growing_period_days ? `(${v.growing_period_days} hari)` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Tanggal Tanam</label>
                  <input
                    type="date"
                    required
                    value={form.planting_date}
                    onChange={(e) => setForm({ ...form, planting_date: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Populasi Awal (batang)</label>
                  <input
                    type="number"
                    min="1"
                    placeholder="mis. 500"
                    value={form.initial_population}
                    onChange={(e) => setForm({ ...form, initial_population: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">Fase Pertumbuhan Saat Ini</label>
                <select
                  value={form.growth_stage}
                  onChange={(e) => setForm({ ...form, growth_stage: e.target.value as GrowthStage })}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {(Object.keys(GROWTH_STAGE_LABELS) as GrowthStage[]).map((stage) => (
                    <option key={stage} value={stage}>{GROWTH_STAGE_LABELS[stage]}</option>
                  ))}
                </select>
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
                  disabled={createCycle.isPending}
                  className="px-4 py-2 rounded-xl text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                >
                  {createCycle.isPending ? 'Memulai...' : 'Mulai Siklus'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
