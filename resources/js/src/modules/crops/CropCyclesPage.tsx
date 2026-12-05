import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ChevronRight, Plus, Sprout } from 'lucide-react';
import { apiRequest, ApiError } from '@/services/apiClient';
import { readOfflineCache, writeOfflineCache } from '@/offline/db';
import { BottomSheet } from '@/components/native/BottomSheet';
import { useToast } from '@/components/native/ToastProvider';
import { CYCLE_STATUS_LABELS, GROWTH_STAGE_LABELS } from '@/utils/labels';
import type { Crop, CropCycle, CropCycleStatus, Farm, GrowthStage, Plot } from '@/types/api';

const CYCLES_CACHE_KEY = 'crop_cycles_list_v1';

export function CropCyclesPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [showSheet, setShowSheet] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | CropCycleStatus>('all');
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

  const filteredCycles = useMemo(() => {
    if (statusFilter === 'all') {
      return cycles;
    }
    return cycles.filter((c) => c.status === statusFilter);
  }, [cycles, statusFilter]);

  const { data: farms = [] } = useQuery({
    queryKey: ['farms'],
    queryFn: async () => (await apiRequest<{ data: Farm[] }>('/farms')).data,
    enabled: showSheet,
  });

  const { data: plots = [] } = useQuery({
    queryKey: ['farm-plots', form.farm_id],
    queryFn: async () => (await apiRequest<{ data: Plot[] }>(`/farms/${form.farm_id}/plots`)).data,
    enabled: showSheet && Boolean(form.farm_id),
  });

  const { data: crops = [] } = useQuery({
    queryKey: ['crops'],
    queryFn: async () => (await apiRequest<{ data: Crop[] }>('/crops')).data,
    enabled: showSheet,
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
      setShowSheet(false);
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
      showToast('Siklus tanam baru berhasil dimulai.');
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
    <div className="space-y-4 sm:space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">Siklus Tanam</h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Pantau umur tanaman (HST) otomatis, fase pertumbuhan, observasi, dan foto.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowSheet(true)}
          className="tap-scale hidden sm:inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 shadow-xs cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Mulai Siklus Tanam
        </button>
      </div>

      {/* Filter Status Chips */}
      {cycles.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {(['all', 'active', 'planned', 'harvested'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`tap-scale px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border cursor-pointer ${
                statusFilter === status
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {status === 'all' ? 'Semua Status' : CYCLE_STATUS_LABELS[status]}
            </button>
          ))}
        </div>
      )}

      {isLoading ? (
        <div className="space-y-3 animate-pulse">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-28 bg-white rounded-2xl border border-slate-200" />
          ))}
        </div>
      ) : cycles.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-8 sm:p-10 text-center">
          <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
            <Sprout className="w-7 h-7" />
          </div>
          <h2 className="mt-4 text-base font-bold text-slate-900">Belum ada siklus tanam</h2>
          <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
            Mulai siklus tanam pada plot yang sudah dibuat agar umur tanaman (HST) dihitung otomatis dari tanggal tanam.
          </p>
          <button
            type="button"
            onClick={() => setShowSheet(true)}
            className="tap-scale mt-5 inline-flex items-center gap-1.5 px-5 py-3 rounded-2xl text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Mulai Siklus Pertama
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
          {filteredCycles.map((cycle) => (
            <Link
              key={cycle.id}
              to={`/crop-cycles/${cycle.id}`}
              className="tap-scale group bg-white rounded-2xl border border-slate-200/90 hover:border-emerald-300 shadow-2xs p-4 sm:p-5 flex flex-col justify-between gap-3.5"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-bold text-base text-slate-900 group-hover:text-emerald-700 truncate">
                      {cycle.crop?.name}
                      {cycle.variety ? ` · ${cycle.variety.variety_name}` : ''}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      {cycle.farm?.name} · {cycle.plot?.name}
                      {cycle.bed ? ` · ${cycle.bed.name}` : ''}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 shrink-0">
                    {cycle.age_days} HST
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-semibold">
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
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-600" />
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* Mobile FAB */}
      <button
        type="button"
        onClick={() => setShowSheet(true)}
        aria-label="Mulai Siklus Tanam"
        className="tap-scale sm:hidden fixed right-4 bottom-20 z-20 inline-flex items-center gap-2 px-4 h-12 rounded-full bg-emerald-600 text-white text-sm font-bold shadow-lg shadow-emerald-700/30 cursor-pointer"
      >
        <Plus className="w-5 h-5" />
        <span>Mulai Siklus</span>
      </button>

      {/* Native BottomSheet */}
      <BottomSheet
        open={showSheet}
        onClose={() => setShowSheet(false)}
        title="Mulai Siklus Tanam Baru"
        subtitle="Umur tanaman (HST) dihitung otomatis dari tanggal tanam"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">{formError}</div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Lahan / Kebun</label>
              <select
                required
                value={form.farm_id}
                onChange={(e) => setForm({ ...form, farm_id: e.target.value, plot_id: '', bed_id: '' })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white"
              >
                <option value="">Pilih lahan...</option>
                {farms.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Plot / Blok</label>
              <select
                required
                disabled={!form.farm_id}
                value={form.plot_id}
                onChange={(e) => setForm({ ...form, plot_id: e.target.value, bed_id: '' })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white disabled:bg-slate-100"
              >
                <option value="">Pilih plot...</option>
                {plots.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {(selectedPlot?.beds?.length ?? 0) > 0 && (
            <div>
              <label className="block text-xs font-semibold text-slate-700">Bedengan (opsional)</label>
              <select
                value={form.bed_id}
                onChange={(e) => setForm({ ...form, bed_id: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white"
              >
                <option value="">Seluruh Plot</option>
                {selectedPlot?.beds?.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Jenis Tanaman</label>
              <select
                required
                value={form.crop_id}
                onChange={(e) => setForm({ ...form, crop_id: e.target.value, variety_id: '' })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white"
              >
                <option value="">Pilih tanaman...</option>
                {crops.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Varietas (opsional)</label>
              <select
                disabled={!form.crop_id}
                value={form.variety_id}
                onChange={(e) => setForm({ ...form, variety_id: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white disabled:bg-slate-100"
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

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Tanggal Tanam</label>
              <input
                type="date"
                required
                value={form.planting_date}
                onChange={(e) => setForm({ ...form, planting_date: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Populasi Awal</label>
              <input
                type="number"
                min="1"
                placeholder="mis. 500"
                value={form.initial_population}
                onChange={(e) => setForm({ ...form, initial_population: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Fase Pertumbuhan Saat Ini</label>
            <select
              value={form.growth_stage}
              onChange={(e) => setForm({ ...form, growth_stage: e.target.value as GrowthStage })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white"
            >
              {(Object.keys(GROWTH_STAGE_LABELS) as GrowthStage[]).map((stage) => (
                <option key={stage} value={stage}>
                  {GROWTH_STAGE_LABELS[stage]}
                </option>
              ))}
            </select>
          </div>

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setShowSheet(false)}
              className="tap-scale flex-1 sm:flex-none px-4 py-3 sm:py-2.5 rounded-xl text-sm font-semibold text-slate-600 bg-slate-100 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={createCycle.isPending}
              className="tap-scale flex-1 px-4 py-3 sm:py-2.5 rounded-xl text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
            >
              {createCycle.isPending ? 'Memulai...' : 'Mulai Siklus'}
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
