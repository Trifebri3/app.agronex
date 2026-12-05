import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CalendarCheck2,
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  Plus,
  Star,
  UserCheck,
  Video,
  XCircle,
} from 'lucide-react';
import { apiRequest, ApiError } from '@/services/apiClient';
import { BottomSheet } from '@/components/native/BottomSheet';
import { useToast } from '@/components/native/ToastProvider';
import type { CropCycle, Farm } from '@/types/api';

interface ExpertItem {
  id: string;
  name: string;
  title: string;
  specialty: string;
  bio: string | null;
  service_modes: string[];
  region: string | null;
  available_days: number[];
  available_hours: string[];
  rating: number;
  completed_sessions_count: number;
}

interface MentoringRequestItem {
  id: string;
  ticket_code: string;
  service_mode: 'field_visit' | 'online';
  topic_category: string;
  title: string;
  description: string;
  scheduled_at: string;
  duration_minutes: number;
  meeting_link: string | null;
  location_address: string | null;
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
  auto_scheduled: boolean;
  expert_notes: string | null;
  expert?: ExpertItem | null;
  farm?: { id: string; name: string; location: string | null } | null;
  crop_cycle?: { id: string; crop?: { name: string } } | null;
}

const TOPIC_OPTIONS = [
  { value: 'agronomy', label: 'Agronomi & Budidaya Tanaman' },
  { value: 'pest_disease', label: 'Hama, Penyakit & PHT' },
  { value: 'iot_automation', label: 'Sensor IoT & Otomasi Irigasi/Fertigasi' },
  { value: 'regenerative_soil', label: 'Pertanian Regeneratif & Kesehatan Tanah' },
  { value: 'farm_finance', label: 'Manajemen Biaya & Bisnis Usaha Tani' },
];

const TOPIC_MAP: Record<string, string> = Object.fromEntries(TOPIC_OPTIONS.map((t) => [t.value, t.label]));

const STATUS_META: Record<string, { label: string; style: string }> = {
  scheduled: { label: 'Terjadwal Otomatis', style: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  in_progress: { label: 'Sedang Berlangsung', style: 'bg-sky-50 text-sky-800 border-sky-200' },
  completed: { label: 'Selesai', style: 'bg-slate-100 text-slate-700 border-slate-200' },
  cancelled: { label: 'Dibatalkan', style: 'bg-rose-50 text-rose-800 border-rose-200' },
};

export function MentoringPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [tab, setTab] = useState<'requests' | 'experts'>('requests');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [form, setForm] = useState({
    service_mode: 'field_visit' as 'field_visit' | 'online',
    topic_category: 'agronomy',
    expert_id: '',
    farm_id: '',
    crop_cycle_id: '',
    preferred_date: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10),
    location_address: '',
    title: '',
    description: '',
  });

  const expertsQuery = useQuery({
    queryKey: ['mentoring-experts'],
    queryFn: () => apiRequest<{ data: ExpertItem[] }>('/mentoring/experts').then((r) => r.data),
  });

  const requestsQuery = useQuery({
    queryKey: ['mentoring-requests'],
    queryFn: () => apiRequest<{ data: MentoringRequestItem[] }>('/mentoring/requests').then((r) => r.data),
  });

  const farmsQuery = useQuery({
    queryKey: ['farms'],
    queryFn: () => apiRequest<{ data: Farm[] }>('/farms').then((r) => r.data),
  });

  const cyclesQuery = useQuery({
    queryKey: ['crop-cycles'],
    queryFn: () => apiRequest<{ data: CropCycle[] }>('/crop-cycles').then((r) => r.data),
  });

  const submitMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ message: string; data: MentoringRequestItem }>('/mentoring/requests', {
        method: 'POST',
        body: {
          ...form,
          expert_id: form.expert_id || null,
          farm_id: form.farm_id || null,
          crop_cycle_id: form.crop_cycle_id || null,
          location_address: form.location_address || null,
        },
      }),
    onSuccess: (res) => {
      setFormError(null);
      setSheetOpen(false);
      setForm({
        service_mode: 'field_visit',
        topic_category: 'agronomy',
        expert_id: '',
        farm_id: '',
        crop_cycle_id: '',
        preferred_date: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10),
        location_address: '',
        title: '',
        description: '',
      });
      showToast(res.message, 'success');
      void queryClient.invalidateQueries({ queryKey: ['mentoring-requests'] });
    },
    onError: (err) => {
      const msg = err instanceof ApiError ? err.message : 'Gagal mengajukan pendampingan.';
      setFormError(msg);
      showToast(msg, 'error');
    },
  });

  const updateStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiRequest<{ message: string }>(`/mentoring/requests/${id}/status`, {
        method: 'PUT',
        body: { status },
      }),
    onSuccess: (res) => {
      showToast(res.message, 'info');
      void queryClient.invalidateQueries({ queryKey: ['mentoring-requests'] });
    },
    onError: (err) => showToast(err instanceof ApiError ? err.message : 'Gagal memperbarui status.', 'error'),
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    submitMutation.mutate();
  };

  const experts = expertsQuery.data ?? [];
  const requests = requestsQuery.data ?? [];
  const farms = farmsQuery.data ?? [];
  const filteredCycles = form.farm_id
    ? (cyclesQuery.data ?? []).filter((c) => c.farm_id === form.farm_id)
    : (cyclesQuery.data ?? []);

  const openRequestForExpert = (expert: ExpertItem, mode: 'field_visit' | 'online') => {
    setForm((prev) => ({
      ...prev,
      expert_id: expert.id,
      topic_category: expert.specialty,
      service_mode: mode,
    }));
    setSheetOpen(true);
  };

  return (
    <div className="space-y-5">
      {/* Header Hero */}
      <section className="rounded-3xl bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-700 text-white p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-100">
              Layanan Pendampingan &amp; Konsultasi Tim Ahli TERRA
            </p>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight mt-0.5">
              Pendampingan Lapangan &amp; Konsultasi Online
            </h1>
            <p className="text-xs sm:text-sm text-emerald-50/90 mt-1 max-w-2xl">
              Ajukan kunjungan agronomis/teknisi IoT ke lahan atau sesi konsultasi online. Sistem otomatis mencocokkan
              ahli dan menerbitkan jadwal tersedia tanpa menunggu antre manual.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className="tap-scale inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl bg-white text-emerald-900 text-xs sm:text-sm font-bold shadow-xs cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            Ajukan Pendampingan
          </button>
        </div>

        {/* Switcher Tab */}
        <div className="mt-4 pt-3.5 border-t border-white/15 flex gap-2">
          <button
            type="button"
            onClick={() => setTab('requests')}
            className={`tap-scale px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
              tab === 'requests' ? 'bg-white text-emerald-900' : 'bg-white/12 text-white hover:bg-white/20'
            }`}
          >
            Jadwal &amp; Pengajuan Saya ({requests.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('experts')}
            className={`tap-scale px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
              tab === 'experts' ? 'bg-white text-emerald-900' : 'bg-white/12 text-white hover:bg-white/20'
            }`}
          >
            Direktori Tim Ahli ({experts.length})
          </button>
        </div>
      </section>

      {/* TAB 1: JADWAL & PENGAJUAN */}
      {tab === 'requests' && (
        <section className="space-y-3">
          {requests.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
              <CalendarCheck2 className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="mt-2 text-sm font-bold text-slate-800">Belum ada jadwal pendampingan</p>
              <p className="text-xs text-slate-500 mt-1">
                Klik tombol <strong>Ajukan Pendampingan</strong> untuk mendapatkan jadwal otomatis kunjungan lapangan
                atau konsultasi online.
              </p>
            </div>
          ) : (
            requests.map((item) => {
              const st = STATUS_META[item.status] ?? STATUS_META.scheduled;
              const isOnlineMode = item.service_mode === 'online';
              return (
                <article
                  key={item.id}
                  className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 space-y-3 shadow-2xs"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white font-mono text-[10px] font-bold">
                          {item.ticket_code}
                        </span>
                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${st.style}`}>
                          {st.label}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                            isOnlineMode ? 'bg-sky-50 text-sky-800' : 'bg-amber-50 text-amber-900'
                          }`}
                        >
                          {isOnlineMode ? <Video className="w-3 h-3" /> : <MapPin className="w-3 h-3" />}
                          {isOnlineMode ? 'Konsultasi Online' : 'Pendampingan Lapangan'}
                        </span>
                      </div>
                      <h2 className="text-base font-bold text-slate-900">{item.title}</h2>
                      <p className="text-xs text-slate-600">{item.description}</p>
                    </div>

                    {item.status === 'scheduled' && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => updateStatusMutation.mutate({ id: item.id, status: 'completed' })}
                          className="tap-scale inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Tandai Selesai
                        </button>
                        <button
                          type="button"
                          onClick={() => updateStatusMutation.mutate({ id: item.id, status: 'cancelled' })}
                          className="tap-scale inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-semibold cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Batal
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Detail Jadwal Otomatis & Tim Ahli */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 text-xs">
                    <div className="flex items-start gap-2">
                      <Clock className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-[10px] font-bold uppercase text-slate-500">Jadwal Otomatis</p>
                        <p className="font-bold text-slate-900">
                          {new Date(item.scheduled_at).toLocaleString('id-ID', {
                            weekday: 'short',
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}{' '}
                          WIB
                        </p>
                        <p className="text-[11px] text-slate-500">Durasi {item.duration_minutes} menit</p>
                      </div>
                    </div>

                    <div className="flex items-start gap-2">
                      <UserCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-[10px] font-bold uppercase text-slate-500">Tim Ahli Ditugaskan</p>
                        <p className="font-bold text-slate-900">{item.expert?.name ?? 'Tim Ahli AGRONEX'}</p>
                        <p className="text-[11px] text-slate-500 truncate">{item.expert?.title}</p>
                      </div>
                    </div>

                    <div className="flex items-start gap-2">
                      {isOnlineMode ? (
                        <Video className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" />
                      ) : (
                        <MapPin className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase text-slate-500">
                          {isOnlineMode ? 'Ruang Konsultasi Online' : 'Lokasi Kunjungan'}
                        </p>
                        {isOnlineMode && item.meeting_link ? (
                          <a
                            href={item.meeting_link}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-bold text-sky-700 hover:underline break-all"
                          >
                            Buka Ruang Video <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        ) : (
                          <p className="font-semibold text-slate-800">
                            {item.farm ? `${item.farm.name} · ` : ''}
                            {item.location_address ?? 'Sesuai koordinat lahan'}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  {item.expert_notes && (
                    <p className="text-xs text-emerald-900 bg-emerald-50/60 border border-emerald-200/70 rounded-xl px-3 py-2">
                      <strong>Catatan Sistem / Ahli:</strong> {item.expert_notes}
                    </p>
                  )}
                </article>
              );
            })
          )}
        </section>
      )}

      {/* TAB 2: DIREKTORI TIM AHLI */}
      {tab === 'experts' && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {experts.map((expert) => (
            <article
              key={expert.id}
              className="bg-white rounded-2xl border border-slate-200/90 p-5 flex flex-col justify-between gap-4 shadow-2xs"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                      {TOPIC_MAP[expert.specialty] ?? expert.specialty}
                    </span>
                    <h3 className="text-base font-bold text-slate-900 mt-1.5">{expert.name}</h3>
                    <p className="text-xs font-medium text-emerald-700">{expert.title}</p>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2 py-1 rounded-xl bg-amber-50 text-amber-800 text-xs font-bold shrink-0">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                    {expert.rating.toFixed(2)}
                  </span>
                </div>

                {expert.bio && <p className="text-xs text-slate-600 leading-relaxed">{expert.bio}</p>}

                <div className="flex flex-wrap gap-1.5 text-[11px] text-slate-600 pt-1">
                  {expert.region && (
                    <span className="px-2 py-0.5 rounded-lg bg-slate-100">Wilayah: {expert.region}</span>
                  )}
                  <span className="px-2 py-0.5 rounded-lg bg-slate-100">
                    {expert.completed_sessions_count} sesi selesai
                  </span>
                  <span className="px-2 py-0.5 rounded-lg bg-slate-100">
                    Slot: {(expert.available_hours ?? []).join(', ')} WIB
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => openRequestForExpert(expert, 'field_visit')}
                  className="tap-scale inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5" /> Kunjungan Lahan
                </button>
                <button
                  type="button"
                  onClick={() => openRequestForExpert(expert, 'online')}
                  className="tap-scale inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-sky-50 text-slate-800 hover:text-sky-800 text-xs font-bold cursor-pointer"
                >
                  <Video className="w-3.5 h-3.5" /> Konsultasi Online
                </button>
              </div>
            </article>
          ))}
        </section>
      )}

      {/* BottomSheet Pengajuan Pendampingan */}
      <BottomSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="Ajukan Pendampingan Tim Ahli"
        subtitle="Jadwal & ahli dicocokkan otomatis sesuai topik dan ketersediaan"
      >
        <form onSubmit={handleSubmit} className="space-y-3">
          {formError && (
            <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">{formError}</div>
          )}

          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100">
            <button
              type="button"
              onClick={() => setForm({ ...form, service_mode: 'field_visit' })}
              className={`tap-scale py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                form.service_mode === 'field_visit' ? 'bg-emerald-600 text-white' : 'text-slate-600'
              }`}
            >
              <MapPin className="w-3.5 h-3.5" /> Pendampingan Lapangan
            </button>
            <button
              type="button"
              onClick={() => setForm({ ...form, service_mode: 'online' })}
              className={`tap-scale py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                form.service_mode === 'online' ? 'bg-sky-600 text-white' : 'text-slate-600'
              }`}
            >
              <Video className="w-3.5 h-3.5" /> Konsultasi Online
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Bidang Keahlian *</label>
              <select
                value={form.topic_category}
                onChange={(e) => setForm({ ...form, topic_category: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              >
                {TOPIC_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Preferensi</label>
              <input
                type="date"
                value={form.preferred_date}
                onChange={(e) => setForm({ ...form, preferred_date: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Pilih Ahli (Opsional)</label>
              <select
                value={form.expert_id}
                onChange={(e) => setForm({ ...form, expert_id: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              >
                <option value="">Otomatis pilihkan ahli terbaik</option>
                {experts.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Lahan Terkait (Opsional)</label>
              <select
                value={form.farm_id}
                onChange={(e) => setForm({ ...form, farm_id: e.target.value, crop_cycle_id: '' })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              >
                <option value="">Umum / Tanpa pilih lahan</option>
                {farms.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredCycles.length > 0 && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Siklus Tanam (Opsional)</label>
              <select
                value={form.crop_cycle_id}
                onChange={(e) => setForm({ ...form, crop_cycle_id: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              >
                <option value="">Tidak dikaitkan</option>
                {filteredCycles.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.crop?.name} · {c.age_days} HST ({c.plot?.name})
                  </option>
                ))}
              </select>
            </div>
          )}

          {form.service_mode === 'field_visit' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Alamat / Titik Temu Lapangan</label>
              <input
                type="text"
                value={form.location_address}
                onChange={(e) => setForm({ ...form, location_address: e.target.value })}
                placeholder="Kosongkan untuk otomatis mengikuti alamat lahan"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Judul Kebutuhan Pendampingan *</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Contoh: Pendampingan kalibrasi sensor & atasi bercak daun cabai"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Keluhan / Detail Kondisi *</label>
            <textarea
              required
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Jelaskan kondisi tanaman, sensor, atau kendala yang ingin didiskusikan bersama tim ahli..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <button
            type="submit"
            disabled={submitMutation.isPending}
            className="tap-scale w-full py-3 rounded-2xl bg-emerald-600 text-white text-sm font-bold disabled:opacity-50 cursor-pointer"
          >
            {submitMutation.isPending ? 'Mencari Slot & Menjadwalkan...' : 'Ajukan & Buat Jadwal Otomatis'}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}

