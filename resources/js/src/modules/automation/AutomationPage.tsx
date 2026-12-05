import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Clock,
  Droplets,
  FlaskConical,
  Play,
  Plus,
  ShieldCheck,
  Square,
  Zap,
} from 'lucide-react';
import { apiRequest, ApiError } from '@/services/apiClient';
import { useOfflineSync } from '@/offline/useOfflineSync';
import { BottomSheet } from '@/components/native/BottomSheet';
import { useToast } from '@/components/native/ToastProvider';
import type { Farm } from '@/types/api';

interface ScheduleItem {
  id: string;
  name: string;
  schedule_type: string;
  start_time: string | null;
  duration_seconds: number;
  enabled: boolean;
  conditions?: { parameter?: string; operator?: string; threshold?: number } | null;
  fertigation_recipe?: { target_ec?: number; target_ph?: number; mix_a_ml?: number; mix_b_ml?: number } | null;
}

interface ZoneItem {
  id: string;
  name: string;
  status: string;
  schedules: ScheduleItem[];
}

interface SystemItem {
  id: string;
  farm_id: string;
  name: string;
  irrigation_type: string;
  status: string;
  max_duration_seconds: number;
  manual_override_enabled: boolean;
  farm?: { id: string; name: string };
  zones: ZoneItem[];
}

const SYSTEM_TYPE_LABELS: Record<string, string> = {
  drip_irrigation: 'Irigasi Tetes Otomatis',
  sprinkler: 'Sprinkler Otomatis',
  fertigation_mixer: 'Pencampuran Pupuk (Fertigasi)',
  smart_pump: 'Pompa Pintar',
};

export function AutomationPage() {
  const { showToast } = useToast();
  const { isOnline } = useOfflineSync();
  const queryClient = useQueryClient();

  const [showSystemSheet, setShowSystemSheet] = useState(false);
  const [scheduleTargetZone, setScheduleTargetZone] = useState<ZoneItem | null>(null);
  const [triggerTargetZone, setTriggerTargetZone] = useState<{ zone: ZoneItem; mode: 'irrigation' | 'fertigation' } | null>(null);

  const [sysForm, setSysForm] = useState({
    farm_id: '',
    name: '',
    irrigation_type: 'drip_irrigation',
    max_duration_seconds: '900',
    default_zone_name: 'Zona Utama A',
  });

  const [schedForm, setSchedForm] = useState({
    name: '',
    schedule_type: 'time_based',
    start_time: '06:30',
    duration_seconds: '300',
    sensor_param: 'soil_moisture',
    sensor_threshold: '40',
    target_ec: '1.6',
    target_ph: '6.2',
    mix_a_ml: '200',
    mix_b_ml: '200',
  });

  const [triggerForm, setTriggerForm] = useState({
    duration_seconds: '300',
    target_ec: '1.6',
    mix_a_ml: '150',
    mix_b_ml: '150',
    notes: '',
  });

  const { data: farms = [] } = useQuery({
    queryKey: ['farms'],
    queryFn: async () => (await apiRequest<{ data: Farm[] }>('/farms')).data,
  });

  const { data: systems = [], isLoading } = useQuery({
    queryKey: ['automation-systems'],
    queryFn: async () => (await apiRequest<{ data: SystemItem[] }>('/automation/systems')).data,
  });

  const createSystem = useMutation({
    mutationFn: () =>
      apiRequest('/automation/systems', {
        method: 'POST',
        body: {
          farm_id: sysForm.farm_id || farms[0]?.id,
          name: sysForm.name,
          irrigation_type: sysForm.irrigation_type,
          max_duration_seconds: Number(sysForm.max_duration_seconds),
          default_zone_name: sysForm.default_zone_name,
        },
      }),
    onSuccess: () => {
      setShowSystemSheet(false);
      setSysForm({ farm_id: '', name: '', irrigation_type: 'drip_irrigation', max_duration_seconds: '900', default_zone_name: 'Zona Utama A' });
      showToast('Sistem otomasi berhasil ditambahkan.');
      void queryClient.invalidateQueries({ queryKey: ['automation-systems'] });
    },
    onError: (err) => showToast(err instanceof ApiError ? err.message : 'Gagal membuat sistem otomasi.', 'error'),
  });

  const createSchedule = useMutation({
    mutationFn: () => {
      if (!scheduleTargetZone) {
        throw new Error('Zona belum dipilih.');
      }
      return apiRequest(`/automation/zones/${scheduleTargetZone.id}/schedules`, {
        method: 'POST',
        body: {
          name: schedForm.name,
          schedule_type: schedForm.schedule_type,
          start_time: schedForm.schedule_type === 'time_based' ? schedForm.start_time : null,
          duration_seconds: Number(schedForm.duration_seconds),
          conditions:
            schedForm.schedule_type === 'sensor_threshold'
              ? { parameter: schedForm.sensor_param, operator: '<', threshold: Number(schedForm.sensor_threshold) }
              : null,
          fertigation_recipe:
            schedForm.schedule_type === 'fertigation_mix'
              ? {
                  target_ec: Number(schedForm.target_ec),
                  target_ph: Number(schedForm.target_ph),
                  mix_a_ml: Number(schedForm.mix_a_ml),
                  mix_b_ml: Number(schedForm.mix_b_ml),
                }
              : null,
        },
      });
    },
    onSuccess: () => {
      setScheduleTargetZone(null);
      showToast('Aturan / jadwal otomasi berhasil disimpan.');
      void queryClient.invalidateQueries({ queryKey: ['automation-systems'] });
    },
    onError: (err) => showToast(err instanceof ApiError ? err.message : 'Gagal menyimpan jadwal.', 'error'),
  });

  const toggleSchedule = useMutation({
    mutationFn: (id: string) => apiRequest(`/automation/schedules/${id}/toggle`, { method: 'PUT' }),
    onSuccess: () => {
      showToast('Status jadwal diperbarui.');
      void queryClient.invalidateQueries({ queryKey: ['automation-systems'] });
    },
  });

  const triggerZone = useMutation({
    mutationFn: () => {
      if (!triggerTargetZone) {
        throw new Error('Zona belum dipilih.');
      }
      return apiRequest(`/automation/zones/${triggerTargetZone.zone.id}/trigger`, {
        method: 'POST',
        body: {
          action_mode: triggerTargetZone.mode,
          duration_seconds: Number(triggerForm.duration_seconds),
          fertigation_details:
            triggerTargetZone.mode === 'fertigation'
              ? {
                  target_ec: Number(triggerForm.target_ec),
                  mix_a_ml: Number(triggerForm.mix_a_ml),
                  mix_b_ml: Number(triggerForm.mix_b_ml),
                }
              : null,
          notes: triggerForm.notes || null,
        },
      });
    },
    onSuccess: () => {
      const mode = triggerTargetZone?.mode;
      setTriggerTargetZone(null);
      showToast(mode === 'fertigation' ? 'Pencampuran pupuk / fertigasi dijalankan!' : 'Penyiraman manual dijalankan!');
      void queryClient.invalidateQueries({ queryKey: ['automation-systems'] });
    },
    onError: (err) => showToast(err instanceof ApiError ? err.message : 'Gagal menjalankan perintah.', 'error'),
  });

  const stopZone = useMutation({
    mutationFn: (zoneId: string) => apiRequest(`/automation/zones/${zoneId}/stop`, { method: 'POST' }),
    onSuccess: () => {
      showToast('Zona dihentikan secara darurat (STOP).', 'info');
      void queryClient.invalidateQueries({ queryKey: ['automation-systems'] });
    },
  });

  const handleSubmitSystem = (e: FormEvent) => {
    e.preventDefault();
    createSystem.mutate();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            Otomasi Irigasi &amp; Pencampuran Pupuk
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Atur jadwal penyiraman otomatis, ambang kelembapan sensor, resep fertigasi EC/pH, dan kontrol manual aman.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowSystemSheet(true)}
          className="tap-scale inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 shadow-xs cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Tambah Sistem Otomasi
        </button>
      </div>

      {/* Safety Banner */}
      <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3.5 text-xs text-emerald-900 flex items-start gap-2.5">
        <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0 text-emerald-700" />
        <p>
          <strong>Pengaman Fail-Safe Aktif:</strong> Setiap sistem memiliki batas durasi maksimum, tombol{' '}
          <strong>Hentikan Darurat (STOP)</strong>, dan pencatatan perintah ber-audit. Perintah aktuator real-time hanya
          dapat dijalankan saat koneksi <strong>Online</strong>.
        </p>
      </div>

      {isLoading ? (
        <div className="h-44 bg-white rounded-2xl border border-slate-200 animate-pulse" />
      ) : systems.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
            <Droplets className="w-7 h-7" />
          </div>
          <h2 className="text-base font-bold text-slate-900">Belum ada sistem irigasi / fertigasi</h2>
          <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
            Tambahkan sistem irigasi tetes, sprinkler, atau unit pencampur pupuk (fertigasi) untuk mulai mengatur jadwal otomatis dan kontrol manual.
          </p>
          <button
            type="button"
            onClick={() => setShowSystemSheet(true)}
            className="tap-scale inline-flex items-center gap-1.5 px-5 py-3 rounded-2xl text-sm font-semibold bg-emerald-600 text-white cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Buat Sistem Pertama
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {systems.map((sys) => (
            <div key={sys.id} className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-bold text-base text-slate-900">{sys.name}</h2>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        sys.status === 'running'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {sys.status === 'running' ? 'Sedang Berjalan' : 'Siaga'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {SYSTEM_TYPE_LABELS[sys.irrigation_type] ?? sys.irrigation_type} · {sys.farm?.name} · Batas Aman:{' '}
                    {Math.round(sys.max_duration_seconds / 60)} menit
                  </p>
                </div>
              </div>

              {/* Zones */}
              <div className="space-y-3">
                {sys.zones.map((zone) => (
                  <div key={zone.id} className="rounded-2xl border border-slate-200 bg-slate-50/60 p-3.5 sm:p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div>
                        <p className="text-sm font-bold text-slate-900 flex items-center gap-2">
                          <span>{zone.name}</span>
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                              zone.status === 'idle'
                                ? 'bg-white border border-slate-200 text-slate-600'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {zone.status === 'watering'
                              ? 'Menyiram'
                              : zone.status === 'fertigating'
                                ? 'Fertigasi Aktif'
                                : 'Idle'}
                          </span>
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {zone.status !== 'idle' ? (
                          <button
                            type="button"
                            disabled={!isOnline}
                            onClick={() => stopZone.mutate(zone.id)}
                            className="tap-scale inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-red-600 text-white hover:bg-red-700 cursor-pointer"
                          >
                            <Square className="w-3.5 h-3.5" /> Hentikan Darurat (STOP)
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={!isOnline}
                              onClick={() => setTriggerTargetZone({ zone, mode: 'irrigation' })}
                              className="tap-scale inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                            >
                              <Play className="w-3.5 h-3.5" /> Siram Manual
                            </button>
                            <button
                              type="button"
                              disabled={!isOnline}
                              onClick={() => setTriggerTargetZone({ zone, mode: 'fertigation' })}
                              className="tap-scale inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
                            >
                              <FlaskConical className="w-3.5 h-3.5" /> Campur Pupuk
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => setScheduleTargetZone(zone)}
                          className="tap-scale inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          <Clock className="w-3.5 h-3.5" /> + Aturan
                        </button>
                      </div>
                    </div>

                    {/* Schedules List */}
                    {zone.schedules.length > 0 && (
                      <div className="space-y-2 pt-2 border-t border-slate-200/80">
                        {zone.schedules.map((sc) => (
                          <div key={sc.id} className="bg-white rounded-xl border border-slate-200 px-3 py-2.5 flex items-center justify-between gap-2 text-xs">
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                                <Zap className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                <span className="truncate">{sc.name}</span>
                              </p>
                              <p className="text-[11px] text-slate-500 mt-0.5">
                                {sc.schedule_type === 'time_based' && `Jadwal Jam ${sc.start_time} · `}
                                {sc.schedule_type === 'sensor_threshold' &&
                                  `Otomatis jika ${sc.conditions?.parameter} < ${sc.conditions?.threshold} · `}
                                {sc.schedule_type === 'fertigation_mix' &&
                                  `Resep Pupuk EC ${sc.fertigation_recipe?.target_ec} / pH ${sc.fertigation_recipe?.target_ph} · `}
                                Durasi {Math.round(sc.duration_seconds / 60)} menit
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => toggleSchedule.mutate(sc.id)}
                              className={`tap-scale px-3 py-1 rounded-full text-[11px] font-bold shrink-0 cursor-pointer ${
                                sc.enabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                              }`}
                            >
                              {sc.enabled ? 'Aktif' : 'Nonaktif'}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Sheet: Create System */}
      <BottomSheet
        open={showSystemSheet}
        onClose={() => setShowSystemSheet(false)}
        title="Tambah Sistem Otomasi"
        subtitle="Penyiraman otomatis atau unit pencampur pupuk (fertigasi)"
      >
        <form onSubmit={handleSubmitSystem} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Lahan</label>
            <select
              required
              value={sysForm.farm_id || farms[0]?.id || ''}
              onChange={(e) => setSysForm({ ...sysForm, farm_id: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white"
            >
              {farms.map((f) => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Nama Sistem</label>
            <input
              type="text"
              required
              placeholder="Irigasi Tetes & Fertigasi Blok Utara"
              value={sysForm.name}
              onChange={(e) => setSysForm({ ...sysForm, name: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Jenis Sistem</label>
              <select
                value={sysForm.irrigation_type}
                onChange={(e) => setSysForm({ ...sysForm, irrigation_type: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white"
              >
                <option value="drip_irrigation">Irigasi Tetes Otomatis</option>
                <option value="fertigation_mixer">Pencampuran Pupuk (Fertigasi)</option>
                <option value="sprinkler">Sprinkler Otomatis</option>
                <option value="smart_pump">Pompa Pintar</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Batas Maks. Aman (detik)</label>
              <input
                type="number"
                min="30"
                max="7200"
                value={sysForm.max_duration_seconds}
                onChange={(e) => setSysForm({ ...sysForm, max_duration_seconds: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Nama Zona Awal</label>
            <input
              type="text"
              value={sysForm.default_zone_name}
              onChange={(e) => setSysForm({ ...sysForm, default_zone_name: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={createSystem.isPending}
            className="tap-scale w-full rounded-xl bg-emerald-600 text-white py-3 text-sm font-semibold hover:bg-emerald-700 cursor-pointer"
          >
            Simpan Sistem Otomasi
          </button>
        </form>
      </BottomSheet>

      {/* Sheet: Add Schedule / Rule */}
      <BottomSheet
        open={scheduleTargetZone !== null}
        onClose={() => setScheduleTargetZone(null)}
        title="Tambah Jadwal / Aturan Otomatis"
        subtitle={scheduleTargetZone?.name}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createSchedule.mutate();
          }}
          className="space-y-3.5"
        >
          <input
            type="text"
            required
            placeholder="Nama aturan (mis. Siram Pagi / Fertigasi AB Mix)"
            value={schedForm.name}
            onChange={(e) => setSchedForm({ ...schedForm, name: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
          />
          <select
            value={schedForm.schedule_type}
            onChange={(e) => setSchedForm({ ...schedForm, schedule_type: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white"
          >
            <option value="time_based">Berbasis Jadwal Jam</option>
            <option value="sensor_threshold">Berbasis Ambang Sensor (Kelembapan/EC)</option>
            <option value="fertigation_mix">Resep Pencampuran Pupuk (Fertigasi)</option>
          </select>

          {schedForm.schedule_type === 'time_based' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700">Jam Mulai</label>
              <input type="time" value={schedForm.start_time} onChange={(e) => setSchedForm({ ...schedForm, start_time: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
            </div>
          )}

          {schedForm.schedule_type === 'sensor_threshold' && (
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Parameter Sensor</label>
                <select value={schedForm.sensor_param} onChange={(e) => setSchedForm({ ...schedForm, sensor_param: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2.5 text-sm bg-white">
                  <option value="soil_moisture">Kelembapan Tanah (%)</option>
                  <option value="soil_ec">EC Tanah (mS/cm)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Aktif Jika Di Bawah</label>
                <input type="number" step="0.1" value={schedForm.sensor_threshold} onChange={(e) => setSchedForm({ ...schedForm, sensor_threshold: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
              </div>
            </div>
          )}

          {schedForm.schedule_type === 'fertigation_mix' && (
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Target EC (mS/cm)</label>
                <input type="number" step="0.1" value={schedForm.target_ec} onChange={(e) => setSchedForm({ ...schedForm, target_ec: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Target pH</label>
                <input type="number" step="0.1" value={schedForm.target_ph} onChange={(e) => setSchedForm({ ...schedForm, target_ph: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Nutrisi A (ml)</label>
                <input type="number" value={schedForm.mix_a_ml} onChange={(e) => setSchedForm({ ...schedForm, mix_a_ml: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Nutrisi B (ml)</label>
                <input type="number" value={schedForm.mix_b_ml} onChange={(e) => setSchedForm({ ...schedForm, mix_b_ml: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700">Durasi (detik)</label>
            <input type="number" min="10" value={schedForm.duration_seconds} onChange={(e) => setSchedForm({ ...schedForm, duration_seconds: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
          </div>

          <button type="submit" disabled={createSchedule.isPending} className="tap-scale w-full rounded-xl bg-emerald-600 text-white py-3 text-sm font-semibold cursor-pointer">
            Simpan Aturan Otomasi
          </button>
        </form>
      </BottomSheet>

      {/* Sheet: Manual Trigger */}
      <BottomSheet
        open={triggerTargetZone !== null}
        onClose={() => setTriggerTargetZone(null)}
        title={triggerTargetZone?.mode === 'fertigation' ? 'Jalankan Pencampuran Pupuk (Fertigasi)' : 'Jalankan Penyiraman Manual'}
        subtitle={triggerTargetZone?.zone.name}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            triggerZone.mutate();
          }}
          className="space-y-3.5"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-700">Durasi (detik)</label>
            <input type="number" min="10" required value={triggerForm.duration_seconds} onChange={(e) => setTriggerForm({ ...triggerForm, duration_seconds: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
          </div>
          {triggerTargetZone?.mode === 'fertigation' && (
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700">Target EC</label>
                <input type="number" step="0.1" value={triggerForm.target_ec} onChange={(e) => setTriggerForm({ ...triggerForm, target_ec: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700">Mix A (ml)</label>
                <input type="number" value={triggerForm.mix_a_ml} onChange={(e) => setTriggerForm({ ...triggerForm, mix_a_ml: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700">Mix B (ml)</label>
                <input type="number" value={triggerForm.mix_b_ml} onChange={(e) => setTriggerForm({ ...triggerForm, mix_b_ml: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm" />
              </div>
            </div>
          )}
          <input
            type="text"
            placeholder="Catatan operator (opsional)"
            value={triggerForm.notes}
            onChange={(e) => setTriggerForm({ ...triggerForm, notes: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
          />
          <button type="submit" disabled={triggerZone.isPending} className="tap-scale w-full rounded-xl bg-emerald-600 text-white py-3 text-sm font-bold cursor-pointer">
            Konfirmasi &amp; Jalankan Sekarang
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}

