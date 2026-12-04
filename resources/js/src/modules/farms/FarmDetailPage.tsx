import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  CloudOff,
  Grid2x2,
  MapPin,
  Plus,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { apiRequest, ApiError } from '@/services/apiClient';
import { readOfflineCache, writeOfflineCache } from '@/offline/db';
import { useOfflineSync } from '@/offline/useOfflineSync';
import { useAuth } from '@/app/AuthContext';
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
  Plot,
  PlotStatus,
} from '@/types/api';

type Tab = 'plots' | 'activities' | 'members' | 'audit';

export function FarmDetailPage() {
  const { farmId = '' } = useParams();
  const { auth } = useAuth();
  const { isOnline, enqueue } = useOfflineSync();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>('plots');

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
  const [activityNotice, setActivityNotice] = useState<string | null>(null);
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

  const { data: activities = [] } = useQuery({
    queryKey: ['farm-activities', farmId],
    queryFn: async () => {
      const res = await apiRequest<{ data: FarmActivity[] }>(`/farms/${farmId}/activities`);
      return res.data;
    },
    enabled: Boolean(farmId) && tab === 'activities',
  });

  const { data: members = [] } = useQuery({
    queryKey: ['farm-members', farmId],
    queryFn: async () => {
      const res = await apiRequest<{
        data: Array<{
          id: string;
          status: string;
          user: { id: string; name: string; email: string };
          role: { slug: string; name: string };
        }>;
      }>(`/farms/${farmId}/members`);
      return res.data;
    },
    enabled: Boolean(farmId) && tab === 'members',
  });

  const { data: auditLogs = [] } = useQuery({
    queryKey: ['farm-audit', farmId],
    queryFn: async () => {
      const res = await apiRequest<{ data: AuditLogItem[] }>(`/farms/${farmId}/audit-logs`);
      return res.data;
    },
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
        },
      }),
    onSuccess: () => {
      setPlotError(null);
      setPlotForm({ name: '', area: '', area_unit: 'm2', soil_type: '', status: 'active' });
      void queryClient.invalidateQueries({ queryKey: ['farm', farmId] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
    onError: (err) => {
      setPlotError(err instanceof ApiError ? err.message : 'Gagal membuat plot baru.');
    },
  });

  const createBed = useMutation({
    mutationFn: ({ plotId, name }: { plotId: string; name: string }) =>
      apiRequest(`/plots/${plotId}/beds`, {
        method: 'POST',
        body: { name },
      }),
    onSuccess: (_data, vars) => {
      setBedInputs((prev) => ({ ...prev, [vars.plotId]: '' }));
      void queryClient.invalidateQueries({ queryKey: ['farm', farmId] });
    },
  });

  const handleLogActivity = async (e: FormEvent) => {
    e.preventDefault();
    setActivityNotice(null);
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
        setActivityNotice('Tersimpan di Antrean Offline (perangkat). Akan disinkronkan otomatis saat online.');
        return;
      }

      await apiRequest(`/farms/${farmId}/activities`, {
        method: 'POST',
        body: payload,
      });
      setActivityForm({ ...activityForm, description: '', quantity: '', unit: '' });
      setActivityNotice('Aktivitas lapangan berhasil dicatat.');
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
      setMemberForm({ email: '', role_slug: 'field_operator' });
      void queryClient.invalidateQueries({ queryKey: ['farm-members', farmId] });
    },
    onError: (err) => {
      setMemberError(err instanceof ApiError ? err.message : 'Gagal menambahkan anggota lahan.');
    },
  });

  if (isLoading || !farm) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-sm text-slate-500">
        Memuat detail lahan...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <Link to="/farms" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-emerald-700">
          <ArrowLeft className="w-3.5 h-3.5" /> Kembali ke Daftar Lahan
        </Link>
        <div className="mt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">{farm.name}</h1>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                {FARMING_MODE_LABELS[farm.farming_mode]}
              </span>
            </div>
            <p className="text-sm text-slate-600 mt-1 flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-slate-400" />
              {farm.location || 'Lokasi belum ditentukan'}
              {farm.area !== null && ` · ${farm.area} ${farm.area_unit}`}
              {farm.elevation !== null && ` · ${farm.elevation} mdpl`}
            </p>
          </div>
          <Link
            to="/crop-cycles"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700"
          >
            Lihat Siklus Tanam
          </Link>
        </div>
      </div>

      {/* Tab */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {[
          { id: 'plots' as Tab, label: 'Plot & Bedengan', icon: Grid2x2 },
          { id: 'activities' as Tab, label: 'Aktivitas Lapangan', icon: Activity },
          { id: 'members' as Tab, label: 'Tim & Peran', icon: Users },
          { id: 'audit' as Tab, label: 'Log Audit', icon: ShieldCheck },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
              tab === id
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            <Icon className="w-4 h-4" />
            {label}
          </button>
        ))}
      </div>

      {/* TAB PLOT & BEDENGAN */}
      {tab === 'plots' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            {(farm.plots ?? []).length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                Belum ada plot di lahan ini. Tambahkan plot baru di formulir sebelah kanan untuk mulai membagi blok lahan.
              </div>
            ) : (
              (farm.plots ?? []).map((plot) => (
                <div key={plot.id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-semibold text-slate-900">{plot.name}</h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {plot.area !== null ? `${plot.area} ${plot.area_unit}` : 'Luas belum diisi'}
                        {plot.soil_type ? ` · Jenis Tanah: ${plot.soil_type}` : ''}
                      </p>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700">
                      {PLOT_STATUS_LABELS[plot.status]}
                    </span>
                  </div>

                  {/* Bedengan */}
                  <div className="pt-2 border-t border-slate-100">
                    <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">
                      Daftar Bedengan ({plot.beds?.length ?? 0})
                    </p>
                    <div className="flex flex-wrap gap-2 mb-3">
                      {(plot.beds ?? []).map((bed) => (
                        <span
                          key={bed.id}
                          className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-medium"
                        >
                          {bed.name}
                        </span>
                      ))}
                      {(plot.beds ?? []).length === 0 && (
                        <span className="text-xs text-slate-400">Belum ada bedengan ditambahkan.</span>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Nama bedengan (mis. Bedengan A1)"
                        value={bedInputs[plot.id] ?? ''}
                        onChange={(e) => setBedInputs({ ...bedInputs, [plot.id]: e.target.value })}
                        className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-emerald-600 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={!bedInputs[plot.id]?.trim() || createBed.isPending}
                        onClick={() =>
                          createBed.mutate({ plotId: plot.id, name: (bedInputs[plot.id] ?? '').trim() })
                        }
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                      >
                        Tambah Bedengan
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Form Tambah Plot */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createPlot.mutate();
            }}
            className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 h-fit"
          >
            <h2 className="font-semibold text-slate-900 flex items-center gap-2">
              <Plus className="w-4 h-4 text-emerald-600" /> Tambah Plot Baru
            </h2>
            {plotError && (
              <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">{plotError}</div>
            )}
            <div>
              <label className="block text-xs font-medium text-slate-700">Nama Plot / Blok</label>
              <input
                type="text"
                required
                value={plotForm.name}
                onChange={(e) => setPlotForm({ ...plotForm, name: e.target.value })}
                placeholder="Blok Utara A"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-700">Luas</label>
                <input
                  type="number"
                  step="0.01"
                  value={plotForm.area}
                  onChange={(e) => setPlotForm({ ...plotForm, area: e.target.value })}
                  placeholder="500"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Satuan</label>
                <select
                  value={plotForm.area_unit}
                  onChange={(e) => setPlotForm({ ...plotForm, area_unit: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm bg-white"
                >
                  <option value="m2">m²</option>
                  <option value="ha">ha</option>
                  <option value="are">are</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Jenis Tanah</label>
              <input
                type="text"
                value={plotForm.soil_type}
                onChange={(e) => setPlotForm({ ...plotForm, soil_type: e.target.value })}
                placeholder="Andosol / Latosol / Aluvial"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={createPlot.isPending}
              className="w-full rounded-xl bg-emerald-600 text-white py-2 text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
            >
              {createPlot.isPending ? 'Menyimpan...' : 'Simpan Plot'}
            </button>
          </form>
        </div>
      )}

      {/* TAB AKTIVITAS */}
      {tab === 'activities' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
            {activities.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">Belum ada aktivitas lapangan tercatat.</div>
            ) : (
              activities.map((item) => (
                <div key={item.id} className="p-4 flex flex-col gap-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-emerald-700 uppercase">
                      {ACTIVITY_TYPE_LABELS[item.activity_type]}
                    </span>
                    <span className="text-xs text-slate-400">{item.activity_date}</span>
                  </div>
                  <p className="text-sm text-slate-900">{item.description}</p>
                  <div className="text-xs text-slate-500 flex flex-wrap gap-2">
                    {item.plot && <span>Plot: {item.plot.name}</span>}
                    {item.quantity !== null && <span>Jumlah: {item.quantity} {item.unit}</span>}
                    {item.recorded_offline && (
                      <span className="text-amber-700 font-medium">· Dicatat Offline</span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleLogActivity} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 h-fit">
            <h2 className="font-semibold text-slate-900 flex items-center justify-between">
              <span>Catat Aktivitas Lapangan</span>
              {!isOnline && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
                  <CloudOff className="w-3 h-3" /> Antrean Offline
                </span>
              )}
            </h2>
            {activityError && (
              <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                {activityError}
              </div>
            )}
            {activityNotice && (
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                {activityNotice}
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-slate-700">Jenis Aktivitas</label>
              <select
                value={activityForm.activity_type}
                onChange={(e) => setActivityForm({ ...activityForm, activity_type: e.target.value as ActivityType })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {(Object.keys(ACTIVITY_TYPE_LABELS) as ActivityType[]).map((t) => (
                  <option key={t} value={t}>{ACTIVITY_TYPE_LABELS[t]}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Plot (opsional)</label>
              <select
                value={activityForm.plot_id}
                onChange={(e) => setActivityForm({ ...activityForm, plot_id: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="">Seluruh Lahan</option>
                {(farm.plots ?? []).map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Tanggal</label>
              <input
                type="date"
                required
                value={activityForm.activity_date}
                onChange={(e) => setActivityForm({ ...activityForm, activity_date: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Deskripsi Kegiatan</label>
              <textarea
                required
                rows={3}
                value={activityForm.description}
                onChange={(e) => setActivityForm({ ...activityForm, description: e.target.value })}
                placeholder="Aplikasi kompos matang dan mulsa jerami di baris utara..."
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                step="0.01"
                placeholder="Jumlah"
                value={activityForm.quantity}
                onChange={(e) => setActivityForm({ ...activityForm, quantity: e.target.value })}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Satuan (kg, L)"
                value={activityForm.unit}
                onChange={(e) => setActivityForm({ ...activityForm, unit: e.target.value })}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-emerald-600 text-white py-2 text-sm font-semibold hover:bg-emerald-700 cursor-pointer"
            >
              {isOnline ? 'Simpan Aktivitas' : 'Simpan ke Antrean Offline'}
            </button>
          </form>
        </div>
      )}

      {/* TAB TIM & PERAN */}
      {tab === 'members' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
            {members.map((m) => (
              <div key={m.id} className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{m.user.name}</p>
                  <p className="text-xs text-slate-500">{m.user.email}</p>
                </div>
                <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                  {ROLE_LABELS[m.role.slug] ?? m.role.name}
                </span>
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              assignMember.mutate();
            }}
            className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 h-fit"
          >
            <h2 className="font-semibold text-slate-900">Tugaskan Anggota Lahan</h2>
            {memberError && (
              <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">{memberError}</div>
            )}
            <input
              type="email"
              required
              placeholder="Email pengguna AGRONEX terdaftar"
              value={memberForm.email}
              onChange={(e) => setMemberForm({ ...memberForm, email: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <select
              value={memberForm.role_slug}
              onChange={(e) => setMemberForm({ ...memberForm, role_slug: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="farm_manager">Manajer Lahan</option>
              <option value="agronomist">Agronomis</option>
              <option value="field_operator">Operator Lapangan</option>
              <option value="viewer">Pemantau (Baca Saja)</option>
            </select>
            <button
              type="submit"
              disabled={assignMember.isPending}
              className="w-full rounded-xl bg-emerald-600 text-white py-2 text-sm font-semibold hover:bg-emerald-700 cursor-pointer"
            >
              Tetapkan Peran
            </button>
          </form>
        </div>
      )}

      {/* TAB AUDIT LOG */}
      {tab === 'audit' && (
        <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
          {auditLogs.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">Belum ada catatan log audit.</div>
          ) : (
            auditLogs.map((log) => (
              <div key={log.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-mono font-semibold text-emerald-800">{log.action}</span>
                  <span className="text-slate-500"> · {log.entity_type}</span>
                  {log.user && <span className="text-slate-700"> · oleh {log.user.name}</span>}
                </div>
                <span className="text-slate-400">{new Date(log.created_at).toLocaleString('id-ID')}</span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
