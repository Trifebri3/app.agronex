import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Leaf,
  Radio,
  ShieldAlert,
  Sparkles,
  ThumbsUp,
} from 'lucide-react';
import { apiRequest } from '@/services/apiClient';
import { BottomSheet } from '@/components/native/BottomSheet';
import { useToast } from '@/components/native/ToastProvider';
import { GROWTH_STAGE_LABELS } from '@/utils/labels';
import type { CropCycle, Farm, GrowthStage } from '@/types/api';

interface AiStatusData {
  active_provider: string;
  active_model: string;
  configured: boolean;
}

interface ContextPreviewData {
  farm: { id: string; name: string; location: string | null; farming_mode: string } | null;
  crop_cycle: {
    id: string;
    crop_name: string;
    variety: string | null;
    plot_name: string | null;
    age_days: number;
    growth_stage: GrowthStage;
  } | null;
  latest_sensors: Array<{
    parameter_code: string;
    parameter_name: string;
    value: number;
    unit: string;
    quality_status: string;
    device_name: string;
  }>;
  recent_observations: Array<{
    date: string;
    plant_condition: string;
    notes: string | null;
  }>;
  data_quality_notes: string[];
}

interface RecommendationActionItem {
  id: string;
  action_name: string;
  description: string | null;
  timing: string | null;
  quantity: number | null;
  unit: string | null;
  required_materials?: string[];
  safety_notes?: string[];
}

interface RecommendationEvidenceItem {
  id: string;
  evidence_type: string;
  excerpt: string;
  relevance_score: number | null;
}

interface RecommendationFeedbackItem {
  id: string;
  action_taken: boolean;
  result: string;
  farmer_feedback: string | null;
  created_at: string;
  user?: { id: string; name: string };
}

interface RecommendationItem {
  id: string;
  title: string;
  mode: 'precision' | 'regen';
  condition_summary: string;
  risk_level: 'low' | 'moderate' | 'high' | 'critical';
  recommendation_type: string;
  status: string;
  confidence_level: 'low' | 'medium' | 'high';
  human_validation_required: boolean;
  created_at: string;
  analysis?: {
    findings?: string[];
    potential_risks?: string[];
    uncertainties?: string[];
  };
  structured_output?: {
    regenerative_considerations?: string[];
    follow_up?: {
      monitoring_interval?: string;
      indicators?: string[];
    };
  };
  farm?: { id: string; name: string };
  crop_cycle?: { id: string; crop?: { name: string } } | null;
  actions: RecommendationActionItem[];
  evidence: RecommendationEvidenceItem[];
  feedback: RecommendationFeedbackItem[];
}

const RISK_META: Record<string, { label: string; style: string }> = {
  low: { label: 'Risiko Rendah', style: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  moderate: { label: 'Risiko Sedang', style: 'bg-amber-50 text-amber-800 border-amber-200' },
  high: { label: 'Risiko Tinggi', style: 'bg-orange-50 text-orange-800 border-orange-200' },
  critical: { label: 'Risiko Kritis', style: 'bg-red-50 text-red-800 border-red-200' },
};

const CONFIDENCE_LABEL: Record<string, string> = {
  low: 'Keyakinan Rendah',
  medium: 'Keyakinan Sedang',
  high: 'Keyakinan Tinggi',
};

const EVIDENCE_LABEL: Record<string, string> = {
  sensor_telemetry: 'Sensor IoT Live',
  scientific_evidence: 'Bukti Ilmiah',
  expert_validated_practice: 'SOP Tervalidasi',
  institutional_guideline: 'Pedoman Institusi',
  local_experience: 'Pengetahuan Lokal',
};

export function RecommendationsPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [farmId, setFarmId] = useState('');
  const [cycleId, setCycleId] = useState('');
  const [mode, setMode] = useState<'precision' | 'regen'>('precision');
  const [question, setQuestion] = useState('');
  const [genError, setGenError] = useState<string | null>(null);

  // Feedback sheet state
  const [feedbackTarget, setFeedbackTarget] = useState<RecommendationItem | null>(null);
  const [actionTaken, setActionTaken] = useState(true);
  const [resultStatus, setResultStatus] = useState<'positive' | 'neutral' | 'negative' | 'pending'>('positive');
  const [farmerFeedback, setFarmerFeedback] = useState('');

  const aiStatusQuery = useQuery({
    queryKey: ['ai-status'],
    queryFn: () => apiRequest<{ data: AiStatusData }>('/ai/status').then((r) => r.data),
  });

  const farmsQuery = useQuery({
    queryKey: ['farms'],
    queryFn: () => apiRequest<{ data: Farm[] }>('/farms').then((r) => r.data),
  });

  const cyclesQuery = useQuery({
    queryKey: ['crop-cycles'],
    queryFn: () => apiRequest<{ data: CropCycle[] }>('/crop-cycles').then((r) => r.data),
  });

  const recommendationsQuery = useQuery({
    queryKey: ['acre-recommendations'],
    queryFn: () => apiRequest<{ data: RecommendationItem[] }>('/ai/recommendations').then((r) => r.data),
  });

  const contextPreviewQuery = useQuery({
    queryKey: ['ai-context-preview', farmId, cycleId],
    enabled: Boolean(farmId),
    queryFn: () => {
      const params = new URLSearchParams();
      if (farmId) {
        params.set('farm_id', farmId);
      }
      if (cycleId) {
        params.set('crop_cycle_id', cycleId);
      }
      return apiRequest<{ data: ContextPreviewData }>(`/ai/context-preview?${params.toString()}`).then((r) => r.data);
    },
  });

  const generateMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ message: string; data: RecommendationItem }>('/ai/recommendations', {
        method: 'POST',
        body: {
          farm_id: farmId,
          crop_cycle_id: cycleId || null,
          mode,
          question: question.trim() || null,
        },
      }),
    onMutate: () => setGenError(null),
    onSuccess: (res) => {
      showToast(res.message, 'success');
      setQuestion('');
      void queryClient.invalidateQueries({ queryKey: ['acre-recommendations'] });
    },
    onError: (err: Error) => {
      setGenError(err.message);
      showToast(err.message, 'error');
    },
  });

  const feedbackMutation = useMutation({
    mutationFn: () => {
      if (!feedbackTarget) {
        throw new Error('Rekomendasi tidak ditemukan.');
      }
      return apiRequest<{ message: string }>(`/ai/recommendations/${feedbackTarget.id}/feedback`, {
        method: 'POST',
        body: {
          action_taken: actionTaken,
          result: resultStatus,
          farmer_feedback: farmerFeedback.trim() || null,
          implementation_date: new Date().toISOString().slice(0, 10),
        },
      });
    },
    onSuccess: (res) => {
      showToast(res.message, 'success');
      setFeedbackTarget(null);
      setFarmerFeedback('');
      void queryClient.invalidateQueries({ queryKey: ['acre-recommendations'] });
    },
    onError: (err: Error) => showToast(err.message, 'error'),
  });

  const farms = farmsQuery.data ?? [];
  const cycles = cyclesQuery.data ?? [];
  const filteredCycles = farmId ? cycles.filter((c) => c.farm_id === farmId) : cycles;
  const recommendations = recommendationsQuery.data ?? [];
  const preview = contextPreviewQuery.data;

  return (
    <div className="space-y-5">
      {/* Header ACRE */}
      <section className="rounded-3xl bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-700 text-white p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-100">
              AGRONEX Contextual Recommendation Engine (ACRE)
            </p>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight mt-0.5">
              Rekomendasi Keputusan Pertanian
            </h1>
            <p className="text-xs sm:text-sm text-emerald-50/90 mt-1 max-w-2xl">
              Menyatukan data sensor IoT, umur HST, observasi lapangan, dan Basis Pengetahuan Hibrida menjadi keputusan
              tindakan yang transparan &amp; dapat diaudit.
            </p>
          </div>
          {aiStatusQuery.data && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-white/15 border border-white/25 text-xs font-semibold self-start">
              <Sparkles className="w-3.5 h-3.5" />
              {aiStatusQuery.data.configured ? 'TERRA AI · ACRE Aktif' : 'Mode Siaga (Hubungi Admin)'}
            </span>
          )}
        </div>
      </section>

      {/* Builder Permintaan Keputusan */}
      <section className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 space-y-4 shadow-2xs">
        <h2 className="text-base font-bold text-slate-900">Minta Rekomendasi Baru</h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">1. Pilih Lahan *</label>
            <select
              value={farmId}
              onChange={(e) => {
                setFarmId(e.target.value);
                setCycleId('');
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900"
            >
              <option value="">-- Pilih Lahan --</option>
              {farms.map((farm) => (
                <option key={farm.id} value={farm.id}>
                  {farm.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">2. Pilih Siklus Tanam (Opsional)</label>
            <select
              value={cycleId}
              onChange={(e) => setCycleId(e.target.value)}
              disabled={!farmId}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 disabled:bg-slate-50"
            >
              <option value="">Semua siklus / Tingkat lahan</option>
              {filteredCycles.map((cycle) => (
                <option key={cycle.id} value={cycle.id}>
                  {cycle.crop?.name ?? 'Tanaman'} · {cycle.age_days} HST ({cycle.plot?.name})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">3. Mode Keputusan</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMode('precision')}
                className={`tap-scale py-2.5 px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                  mode === 'precision'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                Mode Presisi
              </button>
              <button
                type="button"
                onClick={() => setMode('regen')}
                className={`tap-scale py-2.5 px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                  mode === 'regen'
                    ? 'bg-teal-700 text-white border-teal-700'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                Mode Regeneratif
              </button>
            </div>
          </div>
        </div>

        {/* Live Context Preview */}
        {farmId && preview && (
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wide text-slate-600 flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-emerald-600" />
              Pratinjau Konteks Nyata yang Akan Dianalisis ACRE
            </p>

            <div className="flex flex-wrap gap-2 text-xs">
              {preview.crop_cycle && (
                <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-900 font-semibold">
                  {preview.crop_cycle.crop_name} · {preview.crop_cycle.age_days} HST ·{' '}
                  {GROWTH_STAGE_LABELS[preview.crop_cycle.growth_stage]}
                </span>
              )}
              <span className="px-2.5 py-1 rounded-full bg-white border border-slate-200 text-slate-700 font-medium">
                <Radio className="w-3 h-3 inline mr-1 text-emerald-600" />
                {preview.latest_sensors.length} parameter sensor IoT
              </span>
              <span className="px-2.5 py-1 rounded-full bg-white border border-slate-200 text-slate-700 font-medium">
                {preview.recent_observations.length} observasi lapangan terbaru
              </span>
            </div>

            {preview.latest_sensors.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {preview.latest_sensors.slice(0, 6).map((s) => (
                  <span
                    key={s.parameter_code}
                    className="px-2 py-0.5 rounded-lg bg-white border border-slate-200 text-[11px] text-slate-700"
                  >
                    {s.parameter_name}: <strong>{s.value}</strong> {s.unit}
                  </span>
                ))}
              </div>
            )}

            {preview.data_quality_notes.length > 0 && (
              <p className="text-[11px] text-amber-800 flex items-start gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{preview.data_quality_notes.join(' ')}</span>
              </p>
            )}
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Fokus Pertanyaan Keputusan (Opsional)
          </label>
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Contoh: Apakah perlu menaikkan durasi penyiraman atau penambahan kalium minggu ini?"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
          />
        </div>

        {genError && (
          <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">{genError}</div>
        )}

        <button
          type="button"
          disabled={!farmId || generateMutation.isPending}
          onClick={() => generateMutation.mutate()}
          className="tap-scale w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-emerald-600 text-white text-sm font-bold hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
        >
          <Sparkles className="w-4 h-4" />
          {generateMutation.isPending ? 'Menyusun Rekomendasi ACRE...' : 'Buat Rekomendasi Keputusan (ACRE)'}
        </button>
      </section>

      {/* Daftar Riwayat Rekomendasi ACRE */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-slate-900">
          Riwayat Rekomendasi Keputusan ({recommendations.length})
        </h2>

        {recommendations.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
            <ClipboardCheck className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="mt-2 text-sm font-semibold text-slate-700">Belum ada rekomendasi tersimpan</p>
            <p className="text-xs text-slate-500 mt-1">
              Pilih lahan dan klik tombol Buat Rekomendasi Keputusan (ACRE) di atas untuk menghasilkan analisis berbasis
              bukti.
            </p>
          </div>
        ) : (
          recommendations.map((rec) => {
            const risk = RISK_META[rec.risk_level] ?? RISK_META.moderate;
            const regenNotes = rec.structured_output?.regenerative_considerations ?? [];
            const followUp = rec.structured_output?.follow_up;

            return (
              <article
                key={rec.id}
                className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 space-y-4 shadow-2xs"
              >
                {/* Header Kartu */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${risk.style}`}>
                        {risk.label}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                        {rec.mode === 'regen' ? 'Mode Regeneratif' : 'Mode Presisi'}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-700">
                        {CONFIDENCE_LABEL[rec.confidence_level] ?? rec.confidence_level}
                      </span>
                      {rec.status === 'implemented' && (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-teal-100 text-teal-900">
                          Sudah Diterapkan
                        </span>
                      )}
                      {rec.human_validation_required && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                          <ShieldAlert className="w-3 h-3" /> Perlu Validasi Agronomis
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-bold text-slate-900">{rec.title}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {rec.farm?.name}
                      {rec.crop_cycle?.crop?.name ? ` · ${rec.crop_cycle.crop.name}` : ''} ·{' '}
                      {new Date(rec.created_at).toLocaleString('id-ID')}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setFeedbackTarget(rec)}
                    className="tap-scale inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-emerald-50 text-slate-800 hover:text-emerald-800 text-xs font-bold cursor-pointer self-start shrink-0"
                  >
                    <ThumbsUp className="w-3.5 h-3.5" /> Catat Hasil / Umpan Balik
                  </button>
                </div>

                {/* Ringkasan Kondisi */}
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 text-sm text-slate-800">
                  {rec.condition_summary}
                </div>

                {/* Daftar Tindakan */}
                {rec.actions.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-bold uppercase tracking-wide text-slate-600">Tindakan yang Disarankan</p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {rec.actions.map((act) => (
                        <div key={act.id} className="p-3.5 rounded-2xl border border-emerald-200/80 bg-emerald-50/30">
                          <p className="text-sm font-bold text-emerald-950 flex items-start gap-1.5">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                            <span>{act.action_name}</span>
                          </p>
                          {act.description && <p className="text-xs text-slate-700 mt-1">{act.description}</p>}
                          <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
                            {act.timing && (
                              <span className="px-2 py-0.5 rounded-lg bg-white border border-emerald-200 text-emerald-800 font-medium">
                                Waktu: {act.timing}
                              </span>
                            )}
                            {act.quantity !== null && (
                              <span className="px-2 py-0.5 rounded-lg bg-white border border-emerald-200 text-emerald-800 font-semibold">
                                Takaran: {act.quantity} {act.unit ?? ''}
                              </span>
                            )}
                          </div>
                          {act.safety_notes && act.safety_notes.length > 0 && (
                            <p className="text-[11px] text-amber-800 mt-2">
                              Keselamatan: {act.safety_notes.join(' · ')}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Pertimbangan Regeneratif & Ketidakpastian */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {regenNotes.length > 0 && (
                    <div className="p-3 rounded-xl bg-teal-50/60 border border-teal-200/80 text-teal-950">
                      <p className="font-bold flex items-center gap-1 mb-1">
                        <Leaf className="w-3.5 h-3.5 text-teal-700" /> Pertimbangan Regeneratif
                      </p>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {regenNotes.map((n, idx) => (
                          <li key={idx}>{n}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {rec.analysis?.uncertainties && rec.analysis.uncertainties.length > 0 && (
                    <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 text-amber-950">
                      <p className="font-bold flex items-center gap-1 mb-1">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-700" /> Catatan Ketidakpastian Data
                      </p>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {rec.analysis.uncertainties.map((u, idx) => (
                          <li key={idx}>{u}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* Bukti & Tindak Lanjut */}
                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
                  <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1 mr-1">
                    <BookOpen className="w-3.5 h-3.5" /> Bukti Pendukung:
                  </span>
                  {rec.evidence.map((ev) => (
                    <span
                      key={ev.id}
                      className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-200"
                      title={ev.excerpt}
                    >
                      {EVIDENCE_LABEL[ev.evidence_type] ?? ev.evidence_type}
                    </span>
                  ))}
                  {followUp?.monitoring_interval && (
                    <span className="ml-auto text-[11px] text-slate-500">
                      Pemantauan ulang: <strong>{followUp.monitoring_interval}</strong>
                    </span>
                  )}
                </div>

                {/* Riwayat Feedback Petani */}
                {rec.feedback.length > 0 && (
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1.5 text-xs">
                    <p className="font-bold text-slate-700">Umpan Balik Petani</p>
                    {rec.feedback.map((fb) => (
                      <div key={fb.id} className="text-slate-600">
                        <span className="font-semibold text-slate-800">{fb.user?.name ?? 'Petani'}:</span>{' '}
                        {fb.action_taken ? 'Diterapkan' : 'Belum diterapkan'} · Hasil: <strong>{fb.result}</strong>
                        {fb.farmer_feedback ? ` — "${fb.farmer_feedback}"` : ''}
                      </div>
                    ))}
                  </div>
                )}
              </article>
            );
          })
        )}
      </section>

      {/* BottomSheet Umpan Balik Petani */}
      <BottomSheet
        open={Boolean(feedbackTarget)}
        onClose={() => setFeedbackTarget(null)}
        title="Catat Umpan Balik Penerapan"
        subtitle={feedbackTarget?.title}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            feedbackMutation.mutate();
          }}
          className="space-y-3"
        >
          <div className="flex items-center gap-2">
            <input
              id="action-taken-toggle"
              type="checkbox"
              checked={actionTaken}
              onChange={(e) => setActionTaken(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-emerald-600"
            />
            <label htmlFor="action-taken-toggle" className="text-sm font-semibold text-slate-800">
              Rekomendasi ini sudah diterapkan di lapangan
            </label>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Hasil Observasi di Lahan</label>
            <select
              value={resultStatus}
              onChange={(e) => setResultStatus(e.target.value as 'positive' | 'neutral' | 'negative' | 'pending')}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="positive">Positif — Kondisi membaik</option>
              <option value="neutral">Netral — Belum ada perubahan signifikan</option>
              <option value="negative">Negatif — Gejala berlanjut / perlu evaluasi</option>
              <option value="pending">Menunggu hasil pengamatan</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Catatan Lapangan Petani</label>
            <textarea
              rows={3}
              value={farmerFeedback}
              onChange={(e) => setFarmerFeedback(e.target.value)}
              placeholder="Contoh: Setelah irigasi ditambah 10 menit pagi hari, kelembapan tanah naik stabil ke 55%."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={feedbackMutation.isPending}
            className="tap-scale w-full py-3 rounded-2xl bg-emerald-600 text-white text-sm font-bold disabled:opacity-50 cursor-pointer"
          >
            {feedbackMutation.isPending ? 'Menyimpan Umpan Balik...' : 'Simpan Umpan Balik'}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}

