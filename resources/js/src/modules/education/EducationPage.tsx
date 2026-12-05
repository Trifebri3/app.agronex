import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  GraduationCap,
  MapPin,
  Plus,
  Search,
  Users,
  Video,
} from 'lucide-react';
import { apiRequest, ApiError } from '@/services/apiClient';
import { BottomSheet } from '@/components/native/BottomSheet';
import { useToast } from '@/components/native/ToastProvider';

interface EducationEventItem {
  id: string;
  title: string;
  event_type: 'seminar' | 'training' | 'field_school' | 'webinar';
  delivery_mode: 'online' | 'offline' | 'hybrid';
  speaker_name: string;
  speaker_title: string | null;
  summary: string;
  syllabus: string | null;
  starts_at: string;
  ends_at: string | null;
  location_or_link: string | null;
  capacity: number;
  enrolled_count: number;
  is_free: boolean;
  price_idr: number;
  is_enrolled: boolean;
}

interface EducationMaterialItem {
  id: string;
  title: string;
  material_type: 'article' | 'module' | 'video_guide' | 'sop_sheet';
  category: string;
  summary: string;
  content: string;
  author_name: string;
  estimated_minutes: number;
  resource_url: string | null;
  tags: string[] | null;
  views_count: number;
  published_at: string | null;
}

const EVENT_TYPE_LABEL: Record<string, string> = {
  seminar: 'Seminar',
  training: 'Pelatihan Praktik',
  field_school: 'Sekolah Lapang',
  webinar: 'Webinar Online',
};

const MATERIAL_TYPE_LABEL: Record<string, string> = {
  article: 'Artikel Informasi',
  module: 'Modul Pelatihan',
  video_guide: 'Panduan Visual',
  sop_sheet: 'Lembar SOP',
};

const CATEGORY_OPTIONS = [
  { value: '', label: 'Semua Topik' },
  { value: 'budidaya', label: 'Budidaya & Nutrisi' },
  { value: 'iot_otomasi', label: 'IoT & Otomasi' },
  { value: 'regeneratif', label: 'Pertanian Regeneratif' },
  { value: 'hama_penyakit', label: 'Hama & Penyakit' },
  { value: 'bisnis_tani', label: 'Bisnis & Keuangan Tani' },
];

const CATEGORY_MAP: Record<string, string> = Object.fromEntries(CATEGORY_OPTIONS.map((c) => [c.value, c.label]));

export function EducationPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [tab, setTab] = useState<'events' | 'materials'>('events');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeMaterial, setActiveMaterial] = useState<EducationMaterialItem | null>(null);
  const [createSheetOpen, setCreateSheetOpen] = useState(false);

  const [matForm, setMatForm] = useState({
    title: '',
    material_type: 'module',
    category: 'budidaya',
    estimated_minutes: '8',
    summary: '',
    content: '',
  });

  const eventsQuery = useQuery({
    queryKey: ['education-events'],
    queryFn: () => apiRequest<{ data: EducationEventItem[] }>('/education/events').then((r) => r.data),
  });

  const materialsQuery = useQuery({
    queryKey: ['education-materials', categoryFilter, searchQuery],
    queryFn: () => {
      const params = new URLSearchParams();
      if (categoryFilter) {
        params.set('category', categoryFilter);
      }
      if (searchQuery.trim()) {
        params.set('search', searchQuery.trim());
      }
      const qs = params.toString() ? `?${params.toString()}` : '';
      return apiRequest<{ data: EducationMaterialItem[] }>(`/education/materials${qs}`).then((r) => r.data);
    },
  });

  const enrollMutation = useMutation({
    mutationFn: (eventId: string) =>
      apiRequest<{ message: string }>(`/education/events/${eventId}/enroll`, { method: 'POST' }),
    onSuccess: (res) => {
      showToast(res.message, 'success');
      void queryClient.invalidateQueries({ queryKey: ['education-events'] });
    },
    onError: (err) => showToast(err instanceof ApiError ? err.message : 'Gagal mendaftar acara.', 'error'),
  });

  const openMaterialReader = async (mat: EducationMaterialItem) => {
    setActiveMaterial(mat);
    try {
      const res = await apiRequest<{ data: EducationMaterialItem }>(`/education/materials/${mat.id}`);
      setActiveMaterial(res.data);
    } catch {
      // Keep local preview if offline
    }
  };

  const createMaterialMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ message: string }>('/education/materials', {
        method: 'POST',
        body: {
          ...matForm,
          estimated_minutes: Number(matForm.estimated_minutes) || 8,
        },
      }),
    onSuccess: (res) => {
      showToast(res.message, 'success');
      setCreateSheetOpen(false);
      setMatForm({ title: '', material_type: 'module', category: 'budidaya', estimated_minutes: '8', summary: '', content: '' });
      void queryClient.invalidateQueries({ queryKey: ['education-materials'] });
    },
    onError: (err) => showToast(err instanceof ApiError ? err.message : 'Gagal menerbitkan materi.', 'error'),
  });

  const handleCreateMaterial = (e: FormEvent) => {
    e.preventDefault();
    createMaterialMutation.mutate();
  };

  const events = eventsQuery.data ?? [];
  const materials = materialsQuery.data ?? [];

  return (
    <div className="space-y-5">
      {/* Header Hero Akademi TERRA */}
      <section className="rounded-3xl bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-700 text-white p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-100">
              AGRONEX Academy · Pusat Edukasi Pertanian
            </p>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight mt-0.5">
              Seminar, Pelatihan &amp; Perpustakaan Materi
            </h1>
            <p className="text-xs sm:text-sm text-emerald-50/90 mt-1 max-w-2xl">
              Ikuti seminar online, sekolah lapang, pelatihan instalasi IoT/fertigasi, dan akses materi panduan budidaya
              serta manajemen usaha tani kapan saja.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCreateSheetOpen(true)}
            className="tap-scale inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-2xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs sm:text-sm font-bold cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            Bagikan Materi
          </button>
        </div>

        <div className="mt-4 pt-3.5 border-t border-white/15 flex gap-2">
          <button
            type="button"
            onClick={() => setTab('events')}
            className={`tap-scale inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
              tab === 'events' ? 'bg-white text-emerald-900' : 'bg-white/12 text-white hover:bg-white/20'
            }`}
          >
            <GraduationCap className="w-4 h-4" />
            Seminar &amp; Pelatihan ({events.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('materials')}
            className={`tap-scale inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
              tab === 'materials' ? 'bg-white text-emerald-900' : 'bg-white/12 text-white hover:bg-white/20'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            Materi &amp; Informasi ({materials.length})
          </button>
        </div>
      </section>

      {/* TAB 1: SEMINAR & PELATIHAN */}
      {tab === 'events' && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {events.map((ev) => {
            const isOnline = ev.delivery_mode === 'online';
            const remaining = Math.max(0, ev.capacity - ev.enrolled_count);
            return (
              <article
                key={ev.id}
                className="bg-white rounded-2xl border border-slate-200/90 p-5 flex flex-col justify-between gap-4 shadow-2xs"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                      {EVENT_TYPE_LABEL[ev.event_type] ?? ev.event_type}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 capitalize">
                      {ev.delivery_mode === 'online'
                        ? 'Online'
                        : ev.delivery_mode === 'offline'
                          ? 'Tatap Muka Lapangan'
                          : 'Hybrid (Lapangan + Online)'}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-teal-50 text-teal-800">
                      {ev.is_free ? 'Gratis' : `Rp ${ev.price_idr.toLocaleString('id-ID')}`}
                    </span>
                  </div>

                  <h2 className="text-base font-bold text-slate-900 leading-snug">{ev.title}</h2>
                  <p className="text-xs text-slate-600 leading-relaxed">{ev.summary}</p>

                  {ev.syllabus && (
                    <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 text-xs text-slate-700 whitespace-pre-line">
                      <p className="text-[10px] font-bold uppercase text-slate-500 mb-1">Pokok Bahasan</p>
                      {ev.syllabus}
                    </div>
                  )}

                  <div className="space-y-1.5 text-xs text-slate-600 pt-1">
                    <p className="flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      <span className="font-semibold text-slate-800">
                        {new Date(ev.starts_at).toLocaleString('id-ID', {
                          weekday: 'long',
                          day: 'numeric',
                          month: 'long',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        WIB
                      </span>
                    </p>
                    <p className="flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      <span>
                        Pemateri: <strong className="text-slate-800">{ev.speaker_name}</strong>
                        {ev.speaker_title ? ` (${ev.speaker_title})` : ''}
                      </span>
                    </p>
                    <p className="flex items-center gap-1.5">
                      {isOnline ? (
                        <Video className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                      ) : (
                        <MapPin className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      )}
                      <span className="truncate">{ev.location_or_link ?? 'Akan diinformasikan'}</span>
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                  <span className="text-[11px] text-slate-500">
                    {ev.enrolled_count}/{ev.capacity} peserta · sisa {remaining} kursi
                  </span>

                  {ev.is_enrolled ? (
                    <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold">
                      <CheckCircle2 className="w-4 h-4" /> Sudah Terdaftar
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={remaining === 0 || enrollMutation.isPending}
                      onClick={() => enrollMutation.mutate(ev.id)}
                      className="tap-scale px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                    >
                      Daftar Sekarang
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* TAB 2: PERPUSTAKAAN MATERI & INFORMASI */}
      {tab === 'materials' && (
        <section className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 flex flex-col sm:flex-row gap-2.5 shadow-2xs">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari materi sensor, irigasi, pupuk AB-Mix, hama, atau analisa biaya..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs text-slate-900 focus:bg-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
              {CATEGORY_OPTIONS.map((cat) => (
                <button
                  key={cat.value || 'all'}
                  type="button"
                  onClick={() => setCategoryFilter(cat.value)}
                  className={`tap-scale px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer border ${
                    categoryFilter === cat.value
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {materials.map((mat) => (
              <article
                key={mat.id}
                onClick={() => void openMaterialReader(mat)}
                className="tap-scale bg-white rounded-2xl border border-slate-200/90 hover:border-emerald-300 p-4 flex flex-col justify-between gap-3 shadow-2xs cursor-pointer"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                      {MATERIAL_TYPE_LABEL[mat.material_type] ?? mat.material_type}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600">
                      {CATEGORY_MAP[mat.category] ?? mat.category}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 leading-snug">{mat.title}</h3>
                  <p className="text-xs text-slate-600 line-clamp-3">{mat.summary}</p>
                </div>

                <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                  <span className="truncate">{mat.author_name}</span>
                  <span className="inline-flex items-center gap-1 shrink-0 font-semibold text-emerald-700">
                    <Clock className="w-3 h-3" /> {mat.estimated_minutes} mnt · Baca
                  </span>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* BottomSheet Reader Materi */}
      <BottomSheet
        open={Boolean(activeMaterial)}
        onClose={() => setActiveMaterial(null)}
        title={activeMaterial?.title ?? 'Materi Edukasi'}
        subtitle={
          activeMaterial
            ? `${activeMaterial.author_name} · ${activeMaterial.estimated_minutes} menit baca · ${activeMaterial.views_count}x dibaca`
            : undefined
        }
      >
        {activeMaterial && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                {MATERIAL_TYPE_LABEL[activeMaterial.material_type] ?? activeMaterial.material_type}
              </span>
              {(activeMaterial.tags ?? []).map((t) => (
                <span key={t} className="px-2 py-0.5 rounded-full text-[10px] bg-slate-100 text-slate-600">
                  #{t}
                </span>
              ))}
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-700 font-medium">
              {activeMaterial.summary}
            </div>

            <div className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
              {activeMaterial.content}
            </div>

            {activeMaterial.resource_url && (
              <a
                href={activeMaterial.resource_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold"
              >
                Buka Tautan Sumber Tambahan <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        )}
      </BottomSheet>

      {/* BottomSheet Tambah Materi Edukasi */}
      <BottomSheet
        open={createSheetOpen}
        onClose={() => setCreateSheetOpen(false)}
        title="Terbitkan Materi Edukasi Baru"
        subtitle="Bagikan panduan praktis, SOP budidaya, atau modul pelatihan untuk pengguna AGRONEX"
      >
        <form onSubmit={handleCreateMaterial} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Judul Materi *</label>
            <input
              required
              value={matForm.title}
              onChange={(e) => setMatForm({ ...matForm, title: e.target.value })}
              placeholder="Contoh: Panduan Pemupukan Kalsium untuk Mencegah Busuk Ujung Buah"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Jenis</label>
              <select
                value={matForm.material_type}
                onChange={(e) => setMatForm({ ...matForm, material_type: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-2 py-2 text-xs"
              >
                <option value="module">Modul</option>
                <option value="article">Artikel</option>
                <option value="sop_sheet">SOP</option>
                <option value="video_guide">Panduan</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Kategori</label>
              <select
                value={matForm.category}
                onChange={(e) => setMatForm({ ...matForm, category: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-2 py-2 text-xs"
              >
                {CATEGORY_OPTIONS.filter((c) => c.value).map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Durasi (mnt)</label>
              <input
                type="number"
                min="1"
                value={matForm.estimated_minutes}
                onChange={(e) => setMatForm({ ...matForm, estimated_minutes: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Ringkasan Singkat *</label>
            <textarea
              required
              rows={2}
              value={matForm.summary}
              onChange={(e) => setMatForm({ ...matForm, summary: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Isi Materi Lengkap *</label>
            <textarea
              required
              rows={5}
              value={matForm.content}
              onChange={(e) => setMatForm({ ...matForm, content: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <button
            type="submit"
            disabled={createMaterialMutation.isPending}
            className="tap-scale w-full py-3 rounded-2xl bg-emerald-600 text-white text-sm font-bold disabled:opacity-50 cursor-pointer"
          >
            {createMaterialMutation.isPending ? 'Menerbitkan...' : 'Terbitkan Materi Edukasi'}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}

