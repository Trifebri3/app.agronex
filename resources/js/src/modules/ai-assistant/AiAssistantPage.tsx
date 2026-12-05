import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  BookOpen,
  Bot,
  Camera,
  CheckCircle2,
  FilePlus2,
  Image as ImageIcon,
  MessageSquarePlus,
  Send,
  ShieldAlert,
  Sparkles,
  Upload,
} from 'lucide-react';
import { apiRequest } from '@/services/apiClient';
import { BottomSheet } from '@/components/native/BottomSheet';
import { useToast } from '@/components/native/ToastProvider';
import type { Crop, CropCycle, Farm } from '@/types/api';

interface AiStatusData {
  active_provider: string;
  active_model: string;
  configured: boolean;
  capabilities: string[];
}

interface KnowledgeSource {
  id: string;
  source_type: string;
  title: string;
  knowledge_class: string;
  knowledge_class_label?: string;
  excerpt?: string;
}

interface AiMessageItem {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  created_at: string;
  metadata?: {
    sources?: KnowledgeSource[];
  };
}

interface AiConversationItem {
  id: string;
  title: string;
  mode: string;
  farm_id: string | null;
  crop_cycle_id: string | null;
  messages_count?: number;
  updated_at: string;
  farm?: { id: string; name: string } | null;
  crop_cycle?: { id: string; crop?: { name: string } } | null;
  messages?: AiMessageItem[];
}

interface DiagnosisResult {
  diagnosis: {
    ringkasan_visual: string;
    tingkat_risiko: string;
    tingkat_keyakinan: string;
    kemungkinan_kondisi: Array<{
      nama: string;
      kategori: string;
      alasan_visual: string;
    }>;
    ketidakpastian?: string[];
    tindakan_awal?: Array<{
      langkah: string;
      alasan: string;
      catatan_keselamatan?: string;
    }>;
    pertanyaan_lanjutan?: string[];
    perlu_validasi_agronomis?: boolean;
  };
  media_url: string;
  ai_run_id: string;
}

interface KnowledgeCategory {
  id: string;
  name: string;
  slug: string;
}

interface KnowledgeDocumentItem {
  id: string;
  title: string;
  content: string;
  document_type: string;
  knowledge_class: string;
  source_name: string | null;
  crop_relevance: string | null;
  location_relevance: string | null;
  validation_status: string;
  category?: { id: string; name: string } | null;
}

interface LocalKnowledgeItem {
  id: string;
  title: string;
  description: string;
  farming_practice: string;
  location: string | null;
  validation_status: string;
  contributor?: { id: string; name: string } | null;
  crop?: { id: string; name: string } | null;
}

const KNOWLEDGE_CLASS_BADGE: Record<string, { label: string; style: string }> = {
  scientific_evidence: { label: 'Bukti Ilmiah', style: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  expert_validated_practice: { label: 'SOP Tervalidasi Ahli', style: 'bg-teal-50 text-teal-800 border-teal-200' },
  institutional_guideline: { label: 'Pedoman Institusi', style: 'bg-sky-50 text-sky-800 border-sky-200' },
  local_experience: { label: 'Pengetahuan Lokal', style: 'bg-amber-50 text-amber-800 border-amber-200' },
  historical_farm_data: { label: 'Histori Lahan', style: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
  ai_generated_hypothesis: { label: 'Hipotesis AI', style: 'bg-purple-50 text-purple-800 border-purple-200' },
};

const RISK_STYLE: Record<string, string> = {
  rendah: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  sedang: 'bg-amber-50 text-amber-800 border-amber-200',
  tinggi: 'bg-orange-50 text-orange-800 border-orange-200',
  kritis: 'bg-red-50 text-red-800 border-red-200',
};

const IMAGE_TYPE_OPTIONS = [
  { value: 'leaf', label: 'Daun' },
  { value: 'canopy', label: 'Tajuk / Keseluruhan' },
  { value: 'stem', label: 'Batang' },
  { value: 'fruit', label: 'Buah / Bunga' },
  { value: 'soil', label: 'Tanah / Bedengan' },
  { value: 'pest', label: 'Hama / Gejala Khusus' },
];

export function AiAssistantPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const chatBottomRef = useRef<HTMLDivElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const [tab, setTab] = useState<'chat' | 'camera' | 'knowledge'>('chat');

  // Konteks Chatbot
  const [selectedFarmId, setSelectedFarmId] = useState('');
  const [selectedCycleId, setSelectedCycleId] = useState('');
  const [chatMode, setChatMode] = useState<'precision' | 'regen' | 'diagnosis'>('precision');
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [optimisticUserMsg, setOptimisticUserMsg] = useState<string | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);

  // Kamera Diagnosa
  const [camFarmId, setCamFarmId] = useState('');
  const [camCycleId, setCamCycleId] = useState('');
  const [imageType, setImageType] = useState('leaf');
  const [camNotes, setCamNotes] = useState('');
  const [selectedPhoto, setSelectedPhoto] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [diagnosisResult, setDiagnosisResult] = useState<DiagnosisResult | null>(null);
  const [camError, setCamError] = useState<string | null>(null);

  // Basis Pengetahuan Hibrida Sheets
  const [docSheetOpen, setDocSheetOpen] = useState(false);
  const [localSheetOpen, setLocalSheetOpen] = useState(false);
  const [docForm, setDocForm] = useState({
    category_id: '',
    title: '',
    document_type: 'sop',
    knowledge_class: 'expert_validated_practice',
    source_name: '',
    crop_relevance: '',
    location_relevance: '',
    content: '',
  });
  const [localForm, setLocalForm] = useState({
    title: '',
    location: '',
    crop_id: '',
    description: '',
    farming_practice: '',
  });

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

  const cropsQuery = useQuery({
    queryKey: ['crops'],
    queryFn: () => apiRequest<{ data: Crop[] }>('/crops').then((r) => r.data),
  });

  const conversationsQuery = useQuery({
    queryKey: ['ai-conversations'],
    queryFn: () => apiRequest<{ data: AiConversationItem[] }>('/ai/conversations').then((r) => r.data),
  });

  const activeConversationQuery = useQuery({
    queryKey: ['ai-conversation', activeConversationId],
    enabled: Boolean(activeConversationId),
    queryFn: () =>
      apiRequest<{ data: AiConversationItem }>(`/ai/conversations/${activeConversationId}`).then((r) => r.data),
  });

  const knowledgeQuery = useQuery({
    queryKey: ['knowledge-index'],
    queryFn: () =>
      apiRequest<{
        data: {
          categories: KnowledgeCategory[];
          documents: KnowledgeDocumentItem[];
          local_knowledge: LocalKnowledgeItem[];
        };
      }>('/knowledge').then((r) => r.data),
  });

  useEffect(() => {
    if (!selectedPhoto) {
      setPhotoPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(selectedPhoto);
    setPhotoPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedPhoto]);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeConversationQuery.data?.messages?.length, optimisticUserMsg]);

  const sendChatMutation = useMutation({
    mutationFn: (payload: {
      message: string;
      conversation_id?: string;
      farm_id?: string;
      crop_cycle_id?: string;
      mode: string;
    }) =>
      apiRequest<{
        message: string;
        data: { conversation: AiConversationItem; reply: AiMessageItem; sources: KnowledgeSource[] };
      }>('/ai/chat', {
        method: 'POST',
        body: payload,
      }),
    onMutate: (variables) => {
      setChatError(null);
      setOptimisticUserMsg(variables.message);
      setChatInput('');
    },
    onSuccess: (res) => {
      setOptimisticUserMsg(null);
      setActiveConversationId(res.data.conversation.id);
      void queryClient.invalidateQueries({ queryKey: ['ai-conversations'] });
      void queryClient.invalidateQueries({ queryKey: ['ai-conversation', res.data.conversation.id] });
    },
    onError: (err: Error) => {
      setOptimisticUserMsg(null);
      setChatError(err.message);
      showToast(err.message, 'error');
    },
  });

  const diagnoseImageMutation = useMutation({
    mutationFn: async () => {
      if (!selectedPhoto) {
        throw new Error('Silakan ambil atau pilih foto tanaman terlebih dahulu.');
      }
      const formData = new FormData();
      formData.append('photo', selectedPhoto);
      formData.append('image_type', imageType);
      if (camFarmId) {
        formData.append('farm_id', camFarmId);
      }
      if (camCycleId) {
        formData.append('crop_cycle_id', camCycleId);
      }
      if (camNotes.trim()) {
        formData.append('notes', camNotes.trim());
      }
      return apiRequest<{ message: string; data: DiagnosisResult }>('/ai/analyze-image', {
        method: 'POST',
        body: formData,
      });
    },
    onMutate: () => {
      setCamError(null);
    },
    onSuccess: (res) => {
      setDiagnosisResult(res.data);
      showToast(res.message, 'success');
    },
    onError: (err: Error) => {
      setCamError(err.message);
      showToast(err.message, 'error');
    },
  });

  const createDocumentMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ message: string }>('/knowledge', {
        method: 'POST',
        body: {
          ...docForm,
          category_id: docForm.category_id || null,
          source_name: docForm.source_name || null,
          crop_relevance: docForm.crop_relevance || null,
          location_relevance: docForm.location_relevance || null,
        },
      }),
    onSuccess: (res) => {
      showToast(res.message, 'success');
      setDocSheetOpen(false);
      setDocForm({
        category_id: '',
        title: '',
        document_type: 'sop',
        knowledge_class: 'expert_validated_practice',
        source_name: '',
        crop_relevance: '',
        location_relevance: '',
        content: '',
      });
      void queryClient.invalidateQueries({ queryKey: ['knowledge-index'] });
    },
    onError: (err: Error) => showToast(err.message, 'error'),
  });

  const createLocalKnowledgeMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ message: string }>('/knowledge/local', {
        method: 'POST',
        body: {
          ...localForm,
          location: localForm.location || null,
          crop_id: localForm.crop_id || null,
        },
      }),
    onSuccess: (res) => {
      showToast(res.message, 'success');
      setLocalSheetOpen(false);
      setLocalForm({ title: '', location: '', crop_id: '', description: '', farming_practice: '' });
      void queryClient.invalidateQueries({ queryKey: ['knowledge-index'] });
    },
    onError: (err: Error) => showToast(err.message, 'error'),
  });

  const farms = farmsQuery.data ?? [];
  const cycles = cyclesQuery.data ?? [];
  const filteredChatCycles = selectedFarmId ? cycles.filter((c) => c.farm_id === selectedFarmId) : cycles;
  const filteredCamCycles = camFarmId ? cycles.filter((c) => c.farm_id === camFarmId) : cycles;
  const aiStatus = aiStatusQuery.data;
  const messages = activeConversationQuery.data?.messages ?? [];

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed || sendChatMutation.isPending) {
      return;
    }
    sendChatMutation.mutate({
      message: trimmed,
      conversation_id: activeConversationId ?? undefined,
      farm_id: selectedFarmId || undefined,
      crop_cycle_id: selectedCycleId || undefined,
      mode: chatMode,
    });
  };

  return (
    <div className="space-y-4 lg:space-y-5">
      {/* Header + Status Provider AI Jujur */}
      <section className="bg-white rounded-3xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <Bot className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-lg sm:text-xl font-bold text-slate-900">Asisten AI &amp; Kamera Diagnosa</h1>
                <p className="text-xs text-slate-500">
                  Chatbot agronomi kontekstual, diagnosa visual kamera lapangan, &amp; Basis Pengetahuan Hibrida
                </p>
              </div>
            </div>
          </div>

          {aiStatus && (
            <div
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-2xl text-xs font-semibold border self-start sm:self-auto ${
                aiStatus.configured
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>TERRA AI · Sistem Online</span>
              <span className="px-1.5 py-0.5 rounded-full bg-white/80 text-[10px]">
                {aiStatus.configured ? 'Aktif' : 'Mode Lokal'}
              </span>
            </div>
          )}
        </div>

        {aiStatus && !aiStatus.configured && (
          <div className="mt-3 rounded-2xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Layanan AI Sistem Online sedang tidak aktif</p>
              <p className="mt-0.5 text-amber-800">
                Hubungi administrator ruang kerja untuk mengaktifkan layanan AI Online. Fitur Basis Pengetahuan Hibrida
                dan pencatatan lapangan tetap dapat digunakan penuh sekarang.
              </p>
            </div>
          </div>
        )}

        {/* Native Pill Tab Switcher */}
        <div className="mt-4 grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-2xl">
          {[
            { key: 'chat' as const, label: 'Chatbot AI', icon: Bot },
            { key: 'camera' as const, label: 'Kamera Diagnosa', icon: Camera },
            { key: 'knowledge' as const, label: 'Pengetahuan', icon: BookOpen },
          ].map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`tap-scale flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs font-bold cursor-pointer transition-all ${
                tab === key
                  ? 'bg-white text-emerald-800 shadow-2xs border border-slate-200/70'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{label}</span>
            </button>
          ))}
        </div>
      </section>

      {/* TAB 1: CHATBOT AI TERRA */}
      {tab === 'chat' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Sidebar Konteks & Riwayat Percakapan */}
          <aside className="lg:col-span-4 space-y-3">
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 space-y-3 shadow-2xs">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wide text-slate-600">Konteks Agronomi</h2>
                <button
                  type="button"
                  onClick={() => {
                    setActiveConversationId(null);
                    setChatError(null);
                  }}
                  className="tap-scale inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                >
                  <MessageSquarePlus className="w-3.5 h-3.5" /> Chat Baru
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Lahan (Opsional)</label>
                  <select
                    value={selectedFarmId}
                    onChange={(e) => {
                      setSelectedFarmId(e.target.value);
                      setSelectedCycleId('');
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none"
                  >
                    <option value="">Semua / Tanpa filter lahan</option>
                    {farms.map((farm) => (
                      <option key={farm.id} value={farm.id}>
                        {farm.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Siklus Tanam / HST</label>
                  <select
                    value={selectedCycleId}
                    onChange={(e) => setSelectedCycleId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none"
                  >
                    <option value="">Pilih siklus tanam</option>
                    {filteredChatCycles.map((cycle) => (
                      <option key={cycle.id} value={cycle.id}>
                        {cycle.crop?.name ?? 'Tanaman'} · {cycle.age_days} HST ({cycle.farm?.name})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Mode Pendekatan AI</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { value: 'precision' as const, label: 'Presisi' },
                      { value: 'regen' as const, label: 'Regeneratif' },
                      { value: 'diagnosis' as const, label: 'Diagnosa' },
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setChatMode(opt.value)}
                        className={`tap-scale py-1.5 px-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                          chatMode === opt.value
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Riwayat Percakapan */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs">
              <h2 className="text-xs font-bold uppercase tracking-wide text-slate-600 mb-2.5">Riwayat Percakapan</h2>
              {(conversationsQuery.data ?? []).length === 0 ? (
                <p className="text-xs text-slate-500">Belum ada percakapan tersimpan.</p>
              ) : (
                <div className="space-y-1.5 max-h-56 overflow-y-auto">
                  {(conversationsQuery.data ?? []).map((conv) => (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => {
                        setActiveConversationId(conv.id);
                        setChatError(null);
                      }}
                      className={`tap-scale w-full text-left p-2.5 rounded-xl border text-xs cursor-pointer ${
                        activeConversationId === conv.id
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900 font-semibold'
                          : 'bg-slate-50/70 border-slate-200/80 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <p className="truncate">{conv.title}</p>
                      <p className="text-[10px] text-slate-500 mt-0.5 truncate">
                        {conv.farm?.name ?? 'Umum'} · Mode {conv.mode}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </aside>

          {/* Area Percakapan */}
          <section className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/90 flex flex-col min-h-[460px] max-h-[680px] overflow-hidden shadow-2xs">
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {messages.length === 0 && !optimisticUserMsg ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-8 px-4">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mb-3">
                    <Sparkles className="w-6 h-6" />
                  </div>
                  <p className="text-sm font-bold text-slate-900">Tanya Asisten Agronomi TERRA</p>
                  <p className="text-xs text-slate-500 max-w-md mt-1">
                    AI otomatis membaca data lahan, umur HST, pembacaan sensor IoT terbaru, serta membedakan Bukti
                    Ilmiah dan Pengetahuan Lokal.
                  </p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    {[
                      'Kapan waktu penyiraman paling efisien jika kelembapan tanah 38%?',
                      'Bagaimana strategi pemulihan tanah regeneratif pasca panen cabai?',
                      'Apa indikasi awal kekurangan nitrogen vs serangan trips pada daun?',
                    ].map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => setChatInput(prompt)}
                        className="tap-scale text-left text-xs px-3 py-2 rounded-xl bg-slate-50 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-200 text-slate-700 cursor-pointer"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  {messages.map((msg) => {
                    const isUser = msg.role === 'user';
                    const sources = msg.metadata?.sources ?? [];
                    return (
                      <div key={msg.id} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                        <div
                          className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm whitespace-pre-wrap leading-relaxed ${
                            isUser
                              ? 'bg-emerald-600 text-white rounded-br-md'
                              : 'bg-slate-50 text-slate-800 border border-slate-200 rounded-bl-md'
                          }`}
                        >
                          {msg.content}
                        </div>

                        {!isUser && sources.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1.5 max-w-[90%]">
                            {sources.map((src) => {
                              const badge = KNOWLEDGE_CLASS_BADGE[src.knowledge_class] ?? {
                                label: src.knowledge_class_label ?? src.knowledge_class,
                                style: 'bg-slate-100 text-slate-700 border-slate-200',
                              };
                              return (
                                <span
                                  key={`${msg.id}-${src.id}`}
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${badge.style}`}
                                >
                                  <span>{badge.label}:</span>
                                  <span className="truncate max-w-[160px]">{src.title}</span>
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {optimisticUserMsg && (
                    <div className="flex flex-col items-end space-y-2">
                      <div className="max-w-[85%] rounded-2xl rounded-br-md px-4 py-3 text-sm bg-emerald-600 text-white">
                        {optimisticUserMsg}
                      </div>
                      <div className="self-start rounded-2xl rounded-bl-md px-4 py-3 text-xs bg-slate-100 text-slate-600 animate-pulse">
                        TERRA sedang menganalisis konteks lahan, sensor &amp; basis pengetahuan...
                      </div>
                    </div>
                  )}
                </>
              )}
              <div ref={chatBottomRef} />
            </div>

            {chatError && (
              <div className="mx-4 mb-2 rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                {chatError}
              </div>
            )}

            <form onSubmit={handleSendMessage} className="p-3 border-t border-slate-200 bg-slate-50/70 flex gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Tulis pertanyaan agronomi, gejala tanaman, atau jadwal fertigasi..."
                className="flex-1 rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!chatInput.trim() || sendChatMutation.isPending}
                className="tap-scale inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-2xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50 cursor-pointer shrink-0"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">Kirim</span>
              </button>
            </form>
          </section>
        </div>
      )}

      {/* TAB 2: KAMERA DIAGNOSA LAHAN & TANAMAN */}
      {tab === 'camera' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <section className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 space-y-4 shadow-2xs">
            <div>
              <h2 className="text-base font-bold text-slate-900">Ambil Foto Tanaman / Lahan</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Buka kamera belakang HP secara langsung atau unggah foto gejala daun, batang, buah, atau tanah.
              </p>
            </div>

            {/* Direct Mobile Camera Capture Input */}
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null;
                setSelectedPhoto(file);
                setDiagnosisResult(null);
                setCamError(null);
              }}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className="tap-scale w-full rounded-2xl border-2 border-dashed border-emerald-300 bg-emerald-50/50 hover:bg-emerald-50 p-5 flex flex-col items-center justify-center text-center gap-2 cursor-pointer"
            >
              {photoPreviewUrl ? (
                <img
                  src={photoPreviewUrl}
                  alt="Pratinjau foto diagnosa"
                  className="max-h-56 w-full object-cover rounded-xl border border-emerald-200"
                />
              ) : (
                <>
                  <div className="w-14 h-14 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-xs">
                    <Camera className="w-7 h-7" />
                  </div>
                  <p className="text-sm font-bold text-emerald-900">Ketuk untuk Buka Kamera / Pilih Foto</p>
                  <p className="text-[11px] text-emerald-700">Format JPG, PNG, atau WEBP (maks. 5 MB)</p>
                </>
              )}
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Bagian yang Difoto</label>
                <select
                  value={imageType}
                  onChange={(e) => setImageType(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                >
                  {IMAGE_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Lahan (Opsional)</label>
                <select
                  value={camFarmId}
                  onChange={(e) => {
                    setCamFarmId(e.target.value);
                    setCamCycleId('');
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                >
                  <option value="">Tidak dikaitkan</option>
                  {farms.map((farm) => (
                    <option key={farm.id} value={farm.id}>
                      {farm.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Siklus Tanam (Opsional)</label>
              <select
                value={camCycleId}
                onChange={(e) => setCamCycleId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              >
                <option value="">Simpan sebagai foto umum</option>
                {filteredCamCycles.map((cycle) => (
                  <option key={cycle.id} value={cycle.id}>
                    {cycle.crop?.name ?? 'Tanaman'} · {cycle.age_days} HST ({cycle.plot?.name})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Catatan Gejala Lapangan</label>
              <textarea
                rows={3}
                value={camNotes}
                onChange={(e) => setCamNotes(e.target.value)}
                placeholder="Contoh: Daun bawah mulai menguning sejak 3 hari lalu setelah hujan deras..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
              />
            </div>

            {camError && (
              <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">{camError}</div>
            )}

            <button
              type="button"
              disabled={!selectedPhoto || diagnoseImageMutation.isPending}
              onClick={() => diagnoseImageMutation.mutate()}
              className="tap-scale w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-emerald-600 text-white text-sm font-bold hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              {diagnoseImageMutation.isPending ? 'Menganalisis Foto dengan Vision AI...' : 'Mulai Diagnosa Visual AI'}
            </button>
          </section>

          <section className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-2xs">
            <h2 className="text-base font-bold text-slate-900 mb-3">Hasil Diagnosa Visual</h2>

            {!diagnosisResult ? (
              <div className="py-12 text-center text-slate-500">
                <ImageIcon className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                <p className="text-sm font-semibold text-slate-700">Belum ada foto yang didiagnosa</p>
                <p className="text-xs max-w-sm mx-auto mt-1">
                  Foto akan otomatis dianalisis untuk mendeteksi indikasi hama, penyakit, defisiensi hara, atau stres
                  lingkungan beserta tingkat ketidakpastiannya.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-bold border ${
                      RISK_STYLE[diagnosisResult.diagnosis.tingkat_risiko] ?? 'bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                  >
                    Risiko: {diagnosisResult.diagnosis.tingkat_risiko}
                  </span>
                  <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
                    Keyakinan: {diagnosisResult.diagnosis.tingkat_keyakinan}
                  </span>
                  {diagnosisResult.diagnosis.perlu_validasi_agronomis && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                      <ShieldAlert className="w-3.5 h-3.5" /> Disarankan Validasi Agronomis
                    </span>
                  )}
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Ringkasan Visual</p>
                  <p className="text-sm text-slate-800 mt-1">{diagnosisResult.diagnosis.ringkasan_visual}</p>
                </div>

                {diagnosisResult.diagnosis.kemungkinan_kondisi?.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-bold uppercase tracking-wide text-slate-600">Kemungkinan Kondisi</p>
                    {diagnosisResult.diagnosis.kemungkinan_kondisi.map((item, idx) => (
                      <div key={idx} className="p-3 rounded-xl border border-slate-200 bg-white">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-bold text-slate-900">{item.nama}</p>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-800">
                            {item.kategori}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1">{item.alasan_visual}</p>
                      </div>
                    ))}
                  </div>
                )}

                {diagnosisResult.diagnosis.tindakan_awal && diagnosisResult.diagnosis.tindakan_awal.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-bold uppercase tracking-wide text-slate-600">Tindakan Awal yang Aman</p>
                    {diagnosisResult.diagnosis.tindakan_awal.map((act, idx) => (
                      <div key={idx} className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/40">
                        <p className="text-sm font-semibold text-emerald-950 flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          {act.langkah}
                        </p>
                        <p className="text-xs text-slate-700 mt-1">{act.alasan}</p>
                        {act.catatan_keselamatan && (
                          <p className="text-[11px] text-amber-800 mt-1 font-medium">
                            Keselamatan: {act.catatan_keselamatan}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {diagnosisResult.diagnosis.ketidakpastian && diagnosisResult.diagnosis.ketidakpastian.length > 0 && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                    <p className="font-bold mb-1">Keterbatasan &amp; Ketidakpastian Visual</p>
                    <ul className="list-disc pl-4 space-y-0.5">
                      {diagnosisResult.diagnosis.ketidakpastian.map((u, idx) => (
                        <li key={idx}>{u}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: BASIS PENGETAHUAN HIBRIDA */}
      {tab === 'knowledge' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">Basis Pengetahuan Hibrida TERRA</h2>
              <p className="text-xs text-slate-500">
                Memisahkan secara transparan Bukti Ilmiah &amp; SOP Tervalidasi dari Pengetahuan Lokal Petani.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setLocalSheetOpen(true)}
                className="tap-scale inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 text-amber-900 border border-amber-200 text-xs font-bold cursor-pointer"
              >
                <FilePlus2 className="w-3.5 h-3.5" /> Catat Pengetahuan Lokal
              </button>
              <button
                type="button"
                onClick={() => setDocSheetOpen(true)}
                className="tap-scale inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
              >
                <FilePlus2 className="w-3.5 h-3.5" /> Tambah SOP / Referensi Ilmiah
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Dokumen Ilmiah & SOP */}
            <section className="bg-white rounded-2xl border border-slate-200/90 p-4 space-y-3 shadow-2xs">
              <h3 className="text-sm font-bold text-slate-900">
                Dokumen Ilmiah &amp; SOP ({knowledgeQuery.data?.documents.length ?? 0})
              </h3>
              <div className="space-y-2.5">
                {(knowledgeQuery.data?.documents ?? []).map((doc) => {
                  const badge = KNOWLEDGE_CLASS_BADGE[doc.knowledge_class] ?? {
                    label: doc.knowledge_class,
                    style: 'bg-slate-100 text-slate-700 border-slate-200',
                  };
                  return (
                    <article key={doc.id} className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/50">
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge.style}`}>
                          {badge.label}
                        </span>
                        {doc.crop_relevance && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-white border border-slate-200 text-slate-600">
                            {doc.crop_relevance}
                          </span>
                        )}
                      </div>
                      <h4 className="text-sm font-bold text-slate-900">{doc.title}</h4>
                      <p className="text-xs text-slate-600 mt-1 line-clamp-3 whitespace-pre-line">{doc.content}</p>
                      {doc.source_name && (
                        <p className="text-[11px] text-slate-500 mt-2">Sumber: {doc.source_name}</p>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>

            {/* Pengetahuan Lokal Petani */}
            <section className="bg-white rounded-2xl border border-slate-200/90 p-4 space-y-3 shadow-2xs">
              <h3 className="text-sm font-bold text-slate-900">
                Pengetahuan Lokal Petani ({knowledgeQuery.data?.local_knowledge.length ?? 0})
              </h3>
              <div className="space-y-2.5">
                {(knowledgeQuery.data?.local_knowledge ?? []).map((item) => (
                  <article key={item.id} className="p-3.5 rounded-2xl border border-amber-200/80 bg-amber-50/30">
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900">
                        Pengetahuan Lokal · {item.validation_status === 'verified' ? 'Tervalidasi' : 'Belum Tervalidasi Ilmiah'}
                      </span>
                      {item.location && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] bg-white border border-amber-200 text-amber-800">
                          {item.location}
                        </span>
                      )}
                    </div>
                    <h4 className="text-sm font-bold text-slate-900">{item.title}</h4>
                    <p className="text-xs text-slate-700 mt-1">{item.description}</p>
                    <p className="text-xs text-slate-600 mt-1.5 bg-white/80 rounded-xl p-2 border border-amber-100">
                      <strong>Praktik:</strong> {item.farming_practice}
                    </p>
                  </article>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* BottomSheet: Tambah SOP / Dokumen Ilmiah */}
      <BottomSheet
        open={docSheetOpen}
        onClose={() => setDocSheetOpen(false)}
        title="Tambah Dokumen Pengetahuan"
        subtitle="Akan langsung digunakan sebagai referensi Hybrid RAG oleh AI & ACRE"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createDocumentMutation.mutate();
          }}
          className="space-y-3"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Judul Dokumen / SOP</label>
            <input
              required
              value={docForm.title}
              onChange={(e) => setDocForm({ ...docForm, title: e.target.value })}
              placeholder="Contoh: SOP Irigasi Tetes Cabai Fase Generatif"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Klasifikasi Pengetahuan</label>
              <select
                value={docForm.knowledge_class}
                onChange={(e) => setDocForm({ ...docForm, knowledge_class: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs bg-white"
              >
                <option value="scientific_evidence">Bukti Ilmiah</option>
                <option value="expert_validated_practice">SOP Tervalidasi Ahli</option>
                <option value="institutional_guideline">Pedoman Institusi</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Kategori</label>
              <select
                value={docForm.category_id}
                onChange={(e) => setDocForm({ ...docForm, category_id: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs bg-white"
              >
                <option value="">Umum</option>
                {(knowledgeQuery.data?.categories ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Komoditas Relevan</label>
              <input
                value={docForm.crop_relevance}
                onChange={(e) => setDocForm({ ...docForm, crop_relevance: e.target.value })}
                placeholder="Cabai, Padi, Tomat..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Sumber Referensi</label>
              <input
                value={docForm.source_name}
                onChange={(e) => setDocForm({ ...docForm, source_name: e.target.value })}
                placeholder="Balitsa / Kementan / Jurnal"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Isi Panduan / Bukti</label>
            <textarea
              required
              rows={5}
              value={docForm.content}
              onChange={(e) => setDocForm({ ...docForm, content: e.target.value })}
              placeholder="Tuliskan prosedur, ambang batas aman, dan alasan agronomisnya..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <button
            type="submit"
            disabled={createDocumentMutation.isPending}
            className="tap-scale w-full py-3 rounded-2xl bg-emerald-600 text-white text-sm font-bold disabled:opacity-50 cursor-pointer"
          >
            {createDocumentMutation.isPending ? 'Menyimpan...' : 'Simpan ke Basis Pengetahuan'}
          </button>
        </form>
      </BottomSheet>

      {/* BottomSheet: Catat Pengetahuan Lokal */}
      <BottomSheet
        open={localSheetOpen}
        onClose={() => setLocalSheetOpen(false)}
        title="Catat Pengetahuan Lokal Petani"
        subtitle="Ditandai eksplisit sebagai pengalaman lapangan untuk pembelajaran lokal"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createLocalKnowledgeMutation.mutate();
          }}
          className="space-y-3"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Judul Praktik Lokal</label>
            <input
              required
              value={localForm.title}
              onChange={(e) => setLocalForm({ ...localForm, title: e.target.value })}
              placeholder="Contoh: Aplikasi Mulsa Jerami Menahan Suhu Tanah Kemarau"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Lokasi / Wilayah</label>
              <input
                value={localForm.location}
                onChange={(e) => setLocalForm({ ...localForm, location: e.target.value })}
                placeholder="Contoh: Lembang, Jawa Barat"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tanaman</label>
              <select
                value={localForm.crop_id}
                onChange={(e) => setLocalForm({ ...localForm, crop_id: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs bg-white"
              >
                <option value="">Umum</option>
                {(cropsQuery.data ?? []).map((crop) => (
                  <option key={crop.id} value={crop.id}>
                    {crop.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Deskripsi Kondisi</label>
            <textarea
              required
              rows={2}
              value={localForm.description}
              onChange={(e) => setLocalForm({ ...localForm, description: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Cara Penerapan di Lapangan</label>
            <textarea
              required
              rows={3}
              value={localForm.farming_practice}
              onChange={(e) => setLocalForm({ ...localForm, farming_practice: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <button
            type="submit"
            disabled={createLocalKnowledgeMutation.isPending}
            className="tap-scale w-full py-3 rounded-2xl bg-amber-600 text-white text-sm font-bold disabled:opacity-50 cursor-pointer"
          >
            {createLocalKnowledgeMutation.isPending ? 'Menyimpan...' : 'Simpan Catatan Pengetahuan Lokal'}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}

