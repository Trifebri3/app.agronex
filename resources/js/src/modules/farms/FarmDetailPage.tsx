import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  CloudOff,
  Map as MapIcon,
  MapPin,
  Plus,
  ShieldCheck,
  Sprout,
  Users,
  Wallet,
} from 'lucide-react';
import { apiRequest, ApiError } from '@/services/apiClient';
import { readOfflineCache, writeOfflineCache } from '@/offline/db';
import { useOfflineSync } from '@/offline/useOfflineSync';
import { useAuth } from '@/app/AuthContext';
import { BottomSheet } from '@/components/native/BottomSheet';
import { useToast } from '@/components/native/ToastProvider';
import { InteractiveFarmMap } from '@/components/map/InteractiveFarmMap';
import { FarmFinancePanel } from '@/modules/farms/FarmFinancePanel';
import {
  ACTIVITY_TYPE_LABELS,
  FARMING_MODE_LABELS,
  PLOT_STATUS_LABELS,
  ROLE_LABELS,
} from '@/utils/labels';
import type {
  ActivityType,
  AuditLogItem,
  Farm,
  FarmActivity,
  FarmFinanceAnalytics,
  Plot,
  PlotStatus,
  PolygonGeometry,
} from '@/types/api';

type Tab = 'plots' | 'finance' | 'activities' | 'members' | 'audit';

export function FarmDetailPage() {
  const { farmId = '' } = useParams();
  const { auth } = useAuth();
  const { showToast } = useToast();
  const { isOnline, enqueue } = useOfflineSync();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>('plots');
  const [mobileSheet, setMobileSheet] = useState<'plot' | 'activity' | 'member' | null>(null);
  const [pendingPlotGeometry, setPendingPlotGeometry] = useState<PolygonGeometry | null>(null);
  const [financePrefillPlotId, setFinancePrefillPlotId] = useState<string | null>(null);

  const [plotForm, setPlotForm] = useState({
    name: '',
    area: '',
    area_unit: 'm2',
    soil_type: '',
    status: 'active' as PlotStatus,
  });
  const [plotError, setPlotError] = useState<string | null>(null);
  const [bedInputs, setBedInputs] = useState<Record<string, string>>({});
  const [activityForm, setActivityForm] = useState({
    plot_id: '',
    activity_type: 'irrigation' as ActivityType,
    activity_date: new Date().toISOString().slice(0, 10),
    description: '',
    quantity: '',
    unit: '',
  });
  const [activityError, setActivityError] = useState<string | null>(null);
  const [memberForm, setMemberForm] = useState({ email: '', role_slug: 'field_operator' });
  const [memberError, setMemberError] = useState<string | null>(null);

  const { data: farm, isLoading } = useQuery({
    queryKey: ['farm', farmId],
    queryFn: async () => {
      const cacheKey = `farm_detail_${farmId}`;
      try {
        const res = await apiRequest<{ data: Farm }>(`/farms/${farmId}`);
        await writeOfflineCache(cacheKey, res.data);
        return res.data;
      } catch (err) {
        if (!navigator.onLine) {
          const cached = await readOfflineCache<Farm>(cacheKey);
          if (cached) {
            return cached;
          }
        }
        throw err;
      }
    },
    enabled: Boolean(farmId),
  });

  const { data: financeSummary } = useQuery({
    queryKey: ['farm-finance-analytics', farmId, ''],
    queryFn: async () =>
      (await apiRequest<{ data: FarmFinanceAnalytics }>(`/farms/${farmId}/finance/analytics`)).data,
    enabled: Boolean(farmId),
  });

  const { data: activities = [] } = useQuery({
    queryKey: ['farm-activities', farmId],
    queryFn: async () => (await apiRequest<{ data: FarmActivity[] }>(`/farms/${farmId}/activities`)).data,
    enabled: Boolean(farmId) && tab === 'activities',
  });

  const { data: members = [] } = useQuery({
    queryKey: ['farm-members', farmId],
    queryFn: async () =>
      (
        await apiRequest<{
          data: Array<{
            id: string;
            status: string;
            user: { id: string; name: string; email: string };
            role: { slug: string; name: string };
          }>;
        }>(`/farms/${farmId}/members`)
      ).data,
    enabled: Boolean(farmId) && tab === 'members',
  });

  const { data: auditLogs = [] } = useQuery({
    queryKey: ['farm-audit', farmId],
    queryFn: async () => (await apiRequest<{ data: AuditLogItem[] }>(`/farms/${farmId}/audit-logs`)).data,
    enabled: Boolean(farmId) && tab === 'audit',
  });

  const createPlot = useMutation({
    mutationFn: () =>
      apiRequest<{ data: Plot }>(`/farms/${farmId}/plots`, {
        method: 'POST',
        body: {
          name: plotForm.name,
          area: plotForm.area ? Number(plotForm.area) : null,
          area_unit: plotForm.area_unit,
          soil_type: plotForm.soil_type || null,
          status: plotForm.status,
          geometry: pendingPlotGeometry,
        },
      }),
    onSuccess: () => {
      setPlotError(null);
      setMobileSheet(null);
      setPendingPlotGeometry(null);
      setPlotForm({ name: '', area: '', area_unit: 'm2', soil_type: '', status: 'active' });
      showToast('Plot baru berhasil dibuat.');
      void queryClient.invalidateQueries({ queryKey: ['farm', farmId] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
    onError: (err) => {
      setPlotError(err instanceof ApiError ? err.message : 'Gagal membuat plot baru.');
    },
  });

  const saveFarmPolygon = useMutation({
    mutationFn: ({ geometry, center }: { geometry: PolygonGeometry; center: { lat: number; lng: number } }) => {
      const areaHa = geometry.area_m2 ? Number((geometry.area_m2 / 10000).toFixed(3)) : undefined;
      return apiRequest(`/farms/${farmId}`, {
        method: 'PUT',
        body: {
          latitude: Number(center.lat.toFixed(6)),
          longitude: Number(center.lng.toFixed(6)),
          geometry,
          ...(areaHa && areaHa > 0 ? { area: areaHa, area_unit: 'ha' } : {}),
        },
      });
    },
    onSuccess: () => {
      showToast('Batas polygon lahan berhasil disimpan & luas diperbarui.', 'success');
      void queryClient.invalidateQueries({ queryKey: ['farm', farmId] });
      void queryClient.invalidateQueries({ queryKey: ['farm-finance-analytics', farmId] });
    },
    onError: (err) => showToast(err instanceof ApiError ? err.message : 'Gagal menyimpan polygon lahan.', 'error'),
  });

  const savePlotPolygon = useMutation({
    mutationFn: ({ plot, geometry }: { plot: Plot; geometry: PolygonGeometry }) => {
      const areaM2 = geometry.area_m2 ?? plot.area;
      const useHa = areaM2 !== null && areaM2 >= 10000;
      return apiRequest(`/plots/${plot.id}`, {
        method: 'PUT',
        body: {
          name: plot.name,
          soil_type: plot.soil_type,
          soil_description: plot.soil_description,
          status: plot.status,
          geometry,
          area: areaM2 !== null ? (useHa ? Number((areaM2 / 10000).toFixed(3)) : Math.round(areaM2)) : plot.area,
          area_unit: areaM2 !== null ? (useHa ? 'ha' : 'm2') : plot.area_unit,
        },
      });
    },
    onSuccess: () => {
      showToast('Polygon plot berhasil disimpan.', 'success');
      void queryClient.invalidateQueries({ queryKey: ['farm', farmId] });
      void queryClient.invalidateQueries({ queryKey: ['farm-finance-analytics', farmId] });
    },
    onError: (err) => showToast(err instanceof ApiError ? err.message : 'Gagal menyimpan polygon plot.', 'error'),
  });

  const createBed = useMutation({
    mutationFn: ({ plotId, name }: { plotId: string; name: string }) =>
      apiRequest(`/plots/${plotId}/beds`, {
        method: 'POST',
        body: { name },
      }),
    onSuccess: (_data, vars) => {
      setBedInputs((prev) => ({ ...prev, [vars.plotId]: '' }));
      showToast('Bedengan ditambahkan.');
      void queryClient.invalidateQueries({ queryKey: ['farm', farmId] });
    },
  });

  const handleLogActivity = async (e: FormEvent) => {
    e.preventDefault();
    setActivityError(null);

    const payload = {
      plot_id: activityForm.plot_id || null,
      activity_type: activityForm.activity_type,
      activity_date: activityForm.activity_date,
      description: activityForm.description,
      quantity: activityForm.quantity ? Number(activityForm.quantity) : null,
      unit: activityForm.unit || null,
    };

    try {
      if (!isOnline && auth?.user.id) {
        await enqueue({
          user_id: auth.user.id,
          farm_id: farmId,
          entity_type: 'farm_activity',
          payload,
        });
        setActivityForm({ ...activityForm, description: '', quantity: '', unit: '' });
        setMobileSheet(null);
        showToast('Disimpan ke Antrean Offline. Sinkron otomatis saat online.', 'info');
        return;
      }

      await apiRequest(`/farms/${farmId}/activities`, {
        method: 'POST',
        body: payload,
      });
      setActivityForm({ ...activityForm, description: '', quantity: '', unit: '' });
      setMobileSheet(null);
      showToast('Aktivitas lapangan berhasil dicatat.');
      void queryClient.invalidateQueries({ queryKey: ['farm-activities', farmId] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    } catch (err) {
      setActivityError(err instanceof ApiError ? err.message : 'Gagal menyimpan aktivitas lapangan.');
    }
  };

  const assignMember = useMutation({
    mutationFn: () =>
      apiRequest(`/farms/${farmId}/members`, {
        method: 'POST',
        body: memberForm,
      }),
    onSuccess: () => {
      setMemberError(null);
      setMobileSheet(null);
      setMemberForm({ email: '', role_slug: 'field_operator' });
      showToast('Anggota lahan berhasil ditambahkan.');
      void queryClient.invalidateQueries({ queryKey: ['farm-members', farmId] });
    },
    onError: (err) => {
      setMemberError(err instanceof ApiError ? err.message : 'Gagal menambahkan anggota lahan.');
    },
  });

  if (isLoading || !farm) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-28 bg-white rounded-2xl border border-slate-200" />
        <div className="h-44 bg-white rounded-2xl border border-slate-200" />
      </div>
    );
  }

  const plotFormContent = (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        createPlot.mutate();
      }}
      className="space-y-3"
    >
      {plotError && (
        <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">{plotError}</div>
      )}
      {pendingPlotGeometry && (
        <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-2">
          <span>
            <strong>Polygon Peta Siap:</strong> {pendingPlotGeometry.coordinates.length} titik ·{' '}
            {Math.round(pendingPlotGeometry.area_m2 ?? 0).toLocaleString('id-ID')} m²
          </span>
          <button
            type="button"
            onClick={() => setPendingPlotGeometry(null)}
            className="text-emerald-700 font-bold underline cursor-pointer"
          >
            Hapus
          </button>
        </div>
      )}
      <div>
        <label className="block text-xs font-semibold text-slate-700">Nama Plot / Blok</label>
        <input
          type="text"
          required
          value={plotForm.name}
          onChange={(e) => setPlotForm({ ...plotForm, name: e.target.value })}
          placeholder="Blok Utara A"
          className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
        />
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label className="block text-xs font-semibold text-slate-700">Luas</label>
          <input
            type="number"
            step="0.01"
            value={plotForm.area}
            onChange={(e) => setPlotForm({ ...plotForm, area: e.target.value })}
            placeholder="500"
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700">Satuan</label>
          <select
            value={plotForm.area_unit}
            onChange={(e) => setPlotForm({ ...plotForm, area_unit: e.target.value })}
            className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2.5 text-sm bg-white"
          >
            <option value="m2">m²</option>
            <option value="ha">ha</option>
            <option value="are">are</option>
          </select>
        </div>
      </div>
      <div>
        <label className="block text-xs font-semibold text-slate-700">Jenis Tanah</label>
        <input
          type="text"
          value={plotForm.soil_type}
          onChange={(e) => setPlotForm({ ...plotForm, soil_type: e.target.value })}
          placeholder="Andosol / Latosol / Aluvial"
          className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
        />
      </div>
      <button
        type="submit"
        disabled={createPlot.isPending}
        className="tap-scale w-full rounded-xl bg-emerald-600 text-white py-2.5 text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
      >
        {createPlot.isPending ? 'Menyimpan...' : 'Simpan Plot'}
      </button>
    </form>
  );

  const activityFormContent = (
    <form onSubmit={handleLogActivity} className="space-y-3">
      {activityError && (
        <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">{activityError}</div>
      )}
      <div>
        <label className="block text-xs font-semibold text-slate-700">Jenis Aktivitas</label>
        <select
          value={activityForm.activity_type}
          onChange={(e) => setActivityForm({ ...activityForm, activity_type: e.target.value as ActivityType })}
          className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white"
        >
          {(Object.keys(ACTIVITY_TYPE_LABELS) as ActivityType[]).map((t) => (
            <option key={t} value={t}>
              {ACTIVITY_TYPE_LABELS[t]}
            </option>
          ))}
        </select>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label className="block text-xs font-semibold text-slate-700">Plot (opsional)</label>
          <select
            value={activityForm.plot_id}
            onChange={(e) => setActivityForm({ ...activityForm, plot_id: e.target.value })}
            className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2.5 text-sm bg-white"
          >
            <option value="">Seluruh Lahan</option>
            {(farm.plots ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700">Tanggal</label>
          <input
            type="date"
            required
            value={activityForm.activity_date}
            onChange={(e) => setActivityForm({ ...activityForm, activity_date: e.target.value })}
            className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2.5 text-sm"
          />
        </div>
      </div>
      <div>
        <label className="block text-xs font-semibold text-slate-700">Deskripsi Kegiatan</label>
        <textarea
          required
          rows={3}
          value={activityForm.description}
          onChange={(e) => setActivityForm({ ...activityForm, description: e.target.value })}
          placeholder="Aplikasi kompos matang dan mulsa jerami di baris utara..."
          className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
        />
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <input
          type="number"
          step="0.01"
          placeholder="Jumlah"
          value={activityForm.quantity}
          onChange={(e) => setActivityForm({ ...activityForm, quantity: e.target.value })}
          className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
        />
        <input
          type="text"
          placeholder="Satuan (kg, L)"
          value={activityForm.unit}
          onChange={(e) => setActivityForm({ ...activityForm, unit: e.target.value })}
          className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
        />
      </div>
      <button
        type="submit"
        className="tap-scale w-full rounded-xl bg-emerald-600 text-white py-2.5 text-sm font-semibold hover:bg-emerald-700 cursor-pointer"
      >
        {isOnline ? 'Simpan Aktivitas' : 'Simpan ke Antrean Offline'}
      </button>
    </form>
  );

  const memberFormContent = (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        assignMember.mutate();
      }}
      className="space-y-3"
    >
      {memberError && (
        <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">{memberError}</div>
      )}
      <input
        type="email"
        required
        placeholder="Email pengguna terdaftar"
        value={memberForm.email}
        onChange={(e) => setMemberForm({ ...memberForm, email: e.target.value })}
        className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
      />
      <select
        value={memberForm.role_slug}
        onChange={(e) => setMemberForm({ ...memberForm, role_slug: e.target.value })}
        className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white"
      >
        <option value="farm_manager">Manajer Lahan</option>
        <option value="agronomist">Agronomis</option>
        <option value="field_operator">Operator Lapangan</option>
        <option value="viewer">Pemantau (Baca Saja)</option>
      </select>
      <button
        type="submit"
        disabled={assignMember.isPending}
        className="tap-scale w-full rounded-xl bg-emerald-600 text-white py-2.5 text-sm font-semibold hover:bg-emerald-700 cursor-pointer"
      >
        Tetapkan Peran
      </button>
    </form>
  );

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Header Card */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs">
        <Link
          to="/farms"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-emerald-700"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Kembali ke Lahan
        </Link>

        <div className="mt-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">{farm.name}</h1>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                {FARMING_MODE_LABELS[farm.farming_mode]}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 mt-1 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>
                {farm.location || 'Lokasi belum ditentukan'}
                {farm.area !== null && ` · ${farm.area} ${farm.area_unit}`}
                {farm.elevation !== null && ` · ${farm.elevation} mdpl`}
              </span>
            </p>
          </div>
          <Link
            to="/crop-cycles"
            className="tap-scale inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700"
          >
            <Sprout className="w-4 h-4" /> Siklus Tanam
          </Link>
        </div>
      </div>

      {/* Native Horizontal Scrollable Segmented Tabs */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
        {[
          { id: 'plots' as Tab, label: 'Peta & Plot', icon: MapIcon },
          { id: 'finance' as Tab, label: 'Keuangan & Analisa', icon: Wallet },
          { id: 'activities' as Tab, label: 'Aktivitas', icon: Activity },
          { id: 'members' as Tab, label: 'Tim & Peran', icon: Users },
          { id: 'audit' as Tab, label: 'Log Audit', icon: ShieldCheck },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`tap-scale inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer border ${
              tab === id
                ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Mobile Primary Action Bar per Tab */}
      {tab !== 'audit' && tab !== 'finance' && (
        <div className="lg:hidden">
          <button
            type="button"
            onClick={() => setMobileSheet(tab === 'plots' ? 'plot' : tab === 'activities' ? 'activity' : 'member')}
            className="tap-scale w-full flex items-center justify-center gap-2 py-3 rounded-2xl bg-emerald-600 text-white text-sm font-bold shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {tab === 'plots'
              ? 'Tambah Plot Baru'
              : tab === 'activities'
                ? isOnline
                  ? 'Catat Aktivitas Lapangan'
                  : 'Catat Aktivitas (Offline)'
                : 'Tugaskan Anggota Tim'}
          </button>
        </div>
      )}

      {/* TAB PETA INTERAKTIF & PLOT */}
      {tab === 'plots' && (
        <div className="space-y-5">
          <InteractiveFarmMap
            farm={farm}
            plots={farm.plots ?? []}
            plotCosts={Object.fromEntries(
              (financeSummary?.by_plot ?? [])
                .filter((row) => row.plot_id !== null)
                .map((row) => [row.plot_id as string, { expense: row.expense, income: row.income }]),
            )}
            isSaving={saveFarmPolygon.isPending || savePlotPolygon.isPending}
            onSaveFarmPolygon={async (geometry, center) => {
              await saveFarmPolygon.mutateAsync({ geometry, center });
            }}
            onSavePlotPolygon={async (plot, geometry) => {
              await savePlotPolygon.mutateAsync({ plot, geometry });
            }}
            onCreatePlotFromPolygon={(geometry) => {
              setPendingPlotGeometry(geometry);
              const areaM2 = geometry.area_m2 ?? 0;
              const useHa = areaM2 >= 10000;
              setPlotForm((prev) => ({
                ...prev,
                area: useHa ? (areaM2 / 10000).toFixed(2) : String(Math.round(areaM2)),
                area_unit: useHa ? 'ha' : 'm2',
              }));
              showToast('Polygon plot siap! Beri nama plot lalu simpan.', 'info');
              if (window.innerWidth < 1024) {
                setMobileSheet('plot');
              }
            }}
            onQuickLogExpenseForPlot={(plotId) => {
              setFinancePrefillPlotId(plotId);
              setTab('finance');
            }}
          />

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-3.5">
            {(farm.plots ?? []).length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                Belum ada plot di lahan ini. Tambahkan plot untuk mulai membagi blok lahan.
              </div>
            ) : (
              (farm.plots ?? []).map((plot) => (
                <div key={plot.id} className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 space-y-3 shadow-2xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-slate-900">{plot.name}</h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {plot.area !== null ? `${plot.area} ${plot.area_unit}` : 'Luas belum diisi'}
                        {plot.soil_type ? ` · Tanah: ${plot.soil_type}` : ''}
                      </p>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700">
                      {PLOT_STATUS_LABELS[plot.status]}
                    </span>
                  </div>

                  <div className="pt-2.5 border-t border-slate-100">
                    <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wide mb-2">
                      Bedengan ({plot.beds?.length ?? 0})
                    </p>
                    <div className="flex flex-wrap gap-1.5 mb-3">
                      {(plot.beds ?? []).map((bed) => (
                        <span
                          key={bed.id}
                          className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold"
                        >
                          {bed.name}
                        </span>
                      ))}
                      {(plot.beds ?? []).length === 0 && (
                        <span className="text-xs text-slate-400">Belum ada bedengan.</span>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Nama bedengan (mis. A1)"
                        value={bedInputs[plot.id] ?? ''}
                        onChange={(e) => setBedInputs({ ...bedInputs, [plot.id]: e.target.value })}
                        className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-emerald-600 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={!bedInputs[plot.id]?.trim() || createBed.isPending}
                        onClick={() =>
                          createBed.mutate({ plotId: plot.id, name: (bedInputs[plot.id] ?? '').trim() })
                        }
                        className="tap-scale px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                      >
                        Tambah
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="hidden lg:block bg-white rounded-2xl border border-slate-200 p-5 h-fit">
            <h2 className="font-bold text-slate-900 flex items-center gap-2 mb-3">
              <Plus className="w-4 h-4 text-emerald-600" /> Tambah Plot Baru
            </h2>
            {plotFormContent}
          </div>
          </div>
        </div>
      )}

      {/* TAB KEUANGAN & ANALISA PEMBIAYAAN */}
      {tab === 'finance' && (
        <FarmFinancePanel
          farm={farm}
          prefillPlotId={financePrefillPlotId}
          onClearPrefillPlot={() => setFinancePrefillPlotId(null)}
        />
      )}

      {/* TAB AKTIVITAS */}
      {tab === 'activities' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/90 divide-y divide-slate-100 shadow-2xs">
            {activities.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">Belum ada aktivitas lapangan tercatat.</div>
            ) : (
              activities.map((item) => (
                <div key={item.id} className="p-4 flex flex-col gap-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-emerald-700 uppercase">
                      {ACTIVITY_TYPE_LABELS[item.activity_type]}
                    </span>
                    <span className="text-[11px] text-slate-400">{item.activity_date}</span>
                  </div>
                  <p className="text-sm text-slate-900">{item.description}</p>
                  <div className="text-xs text-slate-500 flex flex-wrap gap-2">
                    {item.plot && <span>Plot: {item.plot.name}</span>}
                    {item.quantity !== null && <span>Jumlah: {item.quantity} {item.unit}</span>}
                    {item.recorded_offline && (
                      <span className="text-amber-700 font-semibold">· Dicatat Offline</span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="hidden lg:block bg-white rounded-2xl border border-slate-200 p-5 h-fit">
            <h2 className="font-bold text-slate-900 flex items-center justify-between mb-3">
              <span>Catat Aktivitas</span>
              {!isOnline && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
                  <CloudOff className="w-3 h-3" /> Offline
                </span>
              )}
            </h2>
            {activityFormContent}
          </div>
        </div>
      )}

      {/* TAB TIM & PERAN */}
      {tab === 'members' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/90 divide-y divide-slate-100 shadow-2xs">
            {members.map((m) => (
              <div key={m.id} className="p-4 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 truncate">{m.user.name}</p>
                  <p className="text-xs text-slate-500 truncate">{m.user.email}</p>
                </div>
                <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 shrink-0">
                  {ROLE_LABELS[m.role.slug] ?? m.role.name}
                </span>
              </div>
            ))}
          </div>

          <div className="hidden lg:block bg-white rounded-2xl border border-slate-200 p-5 h-fit">
            <h2 className="font-bold text-slate-900 mb-3">Tugaskan Anggota Lahan</h2>
            {memberFormContent}
          </div>
        </div>
      )}

      {/* TAB LOG AUDIT */}
      {tab === 'audit' && (
        <div className="bg-white rounded-2xl border border-slate-200/90 divide-y divide-slate-100 shadow-2xs">
          {auditLogs.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">Belum ada catatan log audit.</div>
          ) : (
            auditLogs.map((log) => (
              <div key={log.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs">
                <div>
                  <span className="font-mono font-bold text-emerald-800">{log.action}</span>
                  <span className="text-slate-500"> · {log.entity_type}</span>
                  {log.user && <span className="text-slate-700"> · oleh {log.user.name}</span>}
                </div>
                <span className="text-slate-400">{new Date(log.created_at).toLocaleString('id-ID')}</span>
              </div>
            ))
          )}
        </div>
      )}

      {/* Mobile BottomSheets */}
      <BottomSheet
        open={mobileSheet === 'plot'}
        onClose={() => setMobileSheet(null)}
        title="Tambah Plot Baru"
        subtitle={farm.name}
      >
        {plotFormContent}
      </BottomSheet>

      <BottomSheet
        open={mobileSheet === 'activity'}
        onClose={() => setMobileSheet(null)}
        title="Catat Aktivitas Lapangan"
        subtitle={isOnline ? farm.name : 'Mode Offline · Disimpan ke antrean perangkat'}
      >
        {activityFormContent}
      </BottomSheet>

      <BottomSheet
        open={mobileSheet === 'member'}
        onClose={() => setMobileSheet(null)}
        title="Tugaskan Anggota Lahan"
        subtitle={farm.name}
      >
        {memberFormContent}
      </BottomSheet>
    </div>
  );
}
