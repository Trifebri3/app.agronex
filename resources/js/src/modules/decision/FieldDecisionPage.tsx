import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Apple,
  ArrowRight,
  CalendarClock,
  CalendarDays,
  Check,
  CheckCircle2,
  Citrus,
  ClipboardCheck,
  CloudSun,
  Copy,
  Crosshair,
  Droplets,
  Flame,
  FlaskConical,
  Flower2,
  Grid2x2,
  Hand,
  HelpCircle,
  Leaf,
  Loader2,
  MapPin,
  MessageCircle,
  Mic,
  MicOff,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Sprout,
  Square,
  Star,
  Trees,
  Volume2,
  Wheat,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { apiRequest, ApiError } from '@/services/apiClient';
import { useAccessibility } from '@/app/AccessibilityContext';
import { BottomSheet } from '@/components/native/BottomSheet';
import { useToast } from '@/components/native/ToastProvider';
import type { Farm } from '@/types/api';

type MainTab = 'quick' | 'soil' | 'water' | 'environment';

interface QuickDecisionResult {
  ringkasan: {
    farm_name: string;
    plot_name: string;
    lokasi: string;
    elevasi_mdpl: number | null;
    tanaman: string;
    usia_hari: number;
    usia_minggu: number;
    fase_tumbuh: string;
    populasi_tanaman: number;
    status_keseluruhan: string;
    jumlah_peringatan: number;
    sumber_data: {
      iot_parameters_count: number;
      portable_sessions: Record<string, { title: string; recorded_points: number; target_points: number }>;
    };
  };
  keputusan_pupuk: {
    judul: string;
    jenis_pupuk: string;
    dosis_per_tanaman: string;
    estimasi_total_kebun: string;
    frekuensi: string;
    waktu_terbaik: string;
    cara_aplikasi: string;
    tujuan: string;
    catatan_penyesuaian: string[];
  };
  keputusan_lahan: {
    jenis_tanah: string;
    kelembapan_tanah: number | null;
    ph_tanah: number | null;
    ec_tanah: number | null;
    suhu_tanah: number | null;
    titik_perlu_perhatian: string[];
    tindakan: string[];
    warnings: string[];
  };
  keputusan_air: {
    ph_air: number | null;
    ec_air: number | null;
    oksigen_terlarut: number | null;
    tindakan: string[];
    warnings: string[];
  };
  keputusan_lingkungan: {
    suhu_udara: number | null;
    kelembapan_udara: number | null;
    intensitas_cahaya: number | null;
    elevasi_mdpl: number | null;
    tindakan: string[];
    warnings: string[];
  };
  rekomendasi_organik: Array<{ aksi: string; takaran: string; manfaat: string }>;
  rekomendasi_regeneratif: Array<{ aksi: string; detail: string }>;
}

interface PortablePoint {
  id: string;
  point_number: number;
  point_label: string;
  latitude: number | null;
  longitude: number | null;
  rel_x: number;
  rel_y: number;
  readings: Record<string, number> | null;
  condition_flag: 'pending' | 'optimal' | 'warning' | 'critical';
  notes: string | null;
  measured_at: string | null;
}

interface PortableSession {
  id: string;
  farm_id: string;
  plot_id: string | null;
  sensor_domain: 'soil' | 'water' | 'environment';
  title: string;
  sampling_pattern: string;
  target_points: number;
  recorded_points: number;
  crop_name: string | null;
  plant_age_days: number | null;
  status: 'in_progress' | 'completed';
  summary_stats?: {
    averages?: Record<string, number>;
    ranges?: Record<string, { min: number; max: number }>;
    optimal_points_count?: number;
    anomaly_points_count?: number;
    anomaly_points?: string[];
    uniformity_percent?: number;
  };
  action_plan?: {
    headline: string;
    status: string;
    steps: string[];
    hotspot_note: string | null;
  };
  farm?: { id: string; name: string };
  plot?: { id: string; name: string };
  points: PortablePoint[];
}

const QUICK_CROPS: Array<{ name: string; icon: LucideIcon }> = [
  { name: 'Cabai Merah', icon: Flame },
  { name: 'Tomat', icon: Apple },
  { name: 'Bawang Merah', icon: Flower2 },
  { name: 'Padi', icon: Wheat },
  { name: 'Melon', icon: Citrus },
  { name: 'Jagung Manis', icon: Leaf },
];

const QUICK_AGES = [
  { label: '1 Minggu', sub: 'Baru tanam', value: '1', unit: 'weeks' as const },
  { label: '2 Minggu', sub: 'Tumbuh akar', value: '2', unit: 'weeks' as const },
  { label: '4 Minggu', sub: 'Tumbuh daun', value: '4', unit: 'weeks' as const },
  { label: '6 Minggu', sub: 'Mulai bunga', value: '6', unit: 'weeks' as const },
  { label: '8 Minggu', sub: 'Berbuah', value: '8', unit: 'weeks' as const },
];

const QUICK_POPULATIONS = [
  { value: '500', label: '500 pohon' },
  { value: '1000', label: '1.000 pohon' },
  { value: '2400', label: '2.400 pohon' },
  { value: '5000', label: '5.000 pohon' },
];

const FRIENDLY_METRICS: Record<string, { label: string; unit: string; hint: string }> = {
  soil_moisture: { label: 'Kadar Air Tanah', unit: '%', hint: 'Bagus di angka 50 – 70%' },
  soil_ph: { label: 'Keasaman Tanah (pH)', unit: '', hint: 'Bagus di angka 6,0 – 6,8' },
  soil_ec: { label: 'Kandungan Pupuk Tanah', unit: 'mS/cm', hint: 'Bagus di angka 1,0 – 2,0' },
  soil_temperature: { label: 'Suhu Tanah', unit: '°C', hint: 'Bagus di angka 20 – 28 °C' },
  water_ph: { label: 'Keasaman Air (pH)', unit: '', hint: 'Bagus di angka 6,0 – 6,8' },
  water_ec: { label: 'Kepekatan Air Nutrisi', unit: 'mS/cm', hint: 'Bagus di angka 1,2 – 2,2' },
  dissolved_oxygen: { label: 'Kesegaran Air (Oksigen)', unit: 'mg/L', hint: 'Bagus di atas 6,0 mg/L' },
  air_temperature: { label: 'Suhu Udara Kebun', unit: '°C', hint: 'Nyaman di angka 18 – 30 °C' },
  air_humidity: { label: 'Kelembapan Udara', unit: '%', hint: 'Nyaman di angka 55 – 80%' },
  light_intensity: { label: 'Terang Cahaya Matahari', unit: 'lux', hint: 'Cukup di atas 25.000 lux' },
};

const POINT_COLOR: Record<string, { fill: string; label: string }> = {
  pending: { fill: '#475569', label: 'Belum Dicek' },
  optimal: { fill: '#15803d', label: 'Kondisi Bagus' },
  warning: { fill: '#b45309', label: 'Agak Kurang' },
  critical: { fill: '#b91c1c', label: 'Bermasalah' },
};

function describeMetricPlain(metric: string, val: number): { word: string; tone: string } {
  switch (metric) {
    case 'soil_moisture':
      if (val < 40) return { word: 'Kering', tone: 'text-[#991b1b] bg-[#fee2e2] border-[#dc2626]' };
      if (val > 78) return { word: 'Terlalu Basah', tone: 'text-[#78350f] bg-[#fef3c7] border-[#b45309]' };
      return { word: 'Pas / Lembap', tone: 'text-[#14532d] bg-[#e8f0eb] border-[#86a892]' };
    case 'soil_ph':
    case 'water_ph':
      if (val < 5.7) return { word: 'Terlalu Asam', tone: 'text-[#991b1b] bg-[#fee2e2] border-[#dc2626]' };
      if (val > 7.2) return { word: 'Terlalu Basa', tone: 'text-[#78350f] bg-[#fef3c7] border-[#b45309]' };
      return { word: 'Normal / Bagus', tone: 'text-[#14532d] bg-[#e8f0eb] border-[#86a892]' };
    case 'soil_ec':
    case 'water_ec':
      if (val > 2.5) return { word: 'Terlalu Pekat', tone: 'text-[#78350f] bg-[#fef3c7] border-[#b45309]' };
      if (val < 0.8) return { word: 'Kurang Hara', tone: 'text-[#78350f] bg-[#fef3c7] border-[#b45309]' };
      return { word: 'Cukup', tone: 'text-[#14532d] bg-[#e8f0eb] border-[#86a892]' };
    case 'air_temperature':
      if (val > 32) return { word: 'Terlalu Panas', tone: 'text-[#991b1b] bg-[#fee2e2] border-[#dc2626]' };
      if (val < 16) return { word: 'Cukup Dingin', tone: 'text-[#0c4a6e] bg-[#e0f2fe] border-[#0369a1]' };
      return { word: 'Nyaman', tone: 'text-[#14532d] bg-[#e8f0eb] border-[#86a892]' };
    case 'air_humidity':
      if (val > 82) return { word: 'Terlalu Lembap', tone: 'text-[#78350f] bg-[#fef3c7] border-[#b45309]' };
      return { word: 'Nyaman', tone: 'text-[#14532d] bg-[#e8f0eb] border-[#86a892]' };
    default:
      return { word: 'Terpantau', tone: 'text-slate-800 bg-slate-100 border-slate-300' };
  }
}

function statusPill(warningsCount: number) {
  if (warningsCount >= 2) {
    return { text: 'Perlu Segera Ditangani', cls: 'bg-[#b91c1c] text-white border-[#991b1b]' };
  }
  if (warningsCount === 1) {
    return { text: 'Perlu Penyesuaian', cls: 'bg-[#b45309] text-white border-[#92400e]' };
  }
  return { text: 'Kondisi Bagus', cls: 'bg-[#166534] text-white border-[#14532d]' };
}

export function FieldDecisionPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { prefs: a11yPrefs, isSpeaking, isListening, sttSupported, speak, stopSpeaking, startListening, stopListening } =
    useAccessibility();

  const [tab, setTab] = useState<MainTab>('quick');

  // Input super sederhana
  const [farmId, setFarmId] = useState('');
  const [plotId, setPlotId] = useState('');
  const [cropName, setCropName] = useState('Cabai Merah');
  const [ageValue, setAgeValue] = useState('1');
  const [ageUnit, setAgeUnit] = useState<'weeks' | 'days'>('weeks');
  const [plantCount, setPlantCount] = useState('2400');
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [quickResult, setQuickResult] = useState<QuickDecisionResult | null>(null);
  const [checkedTasks, setCheckedTasks] = useState<Record<number, boolean>>({});

  // State Cek Alat Portable
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [newSessionOpen, setNewSessionOpen] = useState(false);
  const [newPattern, setNewPattern] = useState<'w_5' | 'grid_9' | 'grid_16' | 'grid_25'>('grid_25');
  const [selectedPoint, setSelectedPoint] = useState<PortablePoint | null>(null);
  const [pointInputs, setPointInputs] = useState<Record<string, string>>({});
  const [pointNotes, setPointNotes] = useState('');

  const farmsQuery = useQuery({
    queryKey: ['farms-with-plots'],
    queryFn: async () => {
      const list = (await apiRequest<{ data: Farm[] }>('/farms')).data;
      const detailed = await Promise.all(
        list
          .slice(0, 10)
          .map((f) => apiRequest<{ data: Farm }>(`/farms/${f.id}`).then((r) => r.data).catch(() => f)),
      );
      return detailed;
    },
  });

  const farms = farmsQuery.data ?? [];
  const activeFarm = farms.find((f) => f.id === farmId) ?? farms[0] ?? null;
  const activePlots = activeFarm?.plots ?? [];

  useEffect(() => {
    if (!farmId && farms.length > 0) {
      setFarmId(farms[0].id);
      if (farms[0].plots && farms[0].plots.length > 0) {
        setPlotId(farms[0].plots[0].id);
      }
    }
  }, [farmId, farms]);

  const quickMutation = useMutation({
    mutationFn: (override?: {
      farmId?: string;
      plotId?: string;
      cropName?: string;
      ageValue?: string;
      ageUnit?: 'weeks' | 'days';
      plantCount?: string;
    }) =>
      apiRequest<{ message: string; data: QuickDecisionResult }>('/field-decision/quick', {
        method: 'POST',
        body: {
          farm_id: override?.farmId ?? farmId,
          plot_id: (override?.plotId !== undefined ? override.plotId : plotId) || null,
          crop_name: override?.cropName ?? cropName,
          age_value: Number(override?.ageValue ?? ageValue) || 1,
          age_unit: override?.ageUnit ?? ageUnit,
          plant_count: (override?.plantCount ?? plantCount) ? Number(override?.plantCount ?? plantCount) : null,
        },
      }),
    onSuccess: (res) => {
      setQuickResult(res.data);
      setCheckedTasks({});
      if (a11yPrefs.autoSpeak) {
        const r = res.data.ringkasan;
        const p = res.data.keputusan_pupuk;
        speak(
          `Panduan kebun untuk ${r.tanaman} umur ${r.usia_minggu} minggu. Pupuk hari ini: ${p.jenis_pupuk}, takaran ${p.dosis_per_tanaman}, total ${p.estimasi_total_kebun}.`,
        );
      }
    },
    onError: (err) => showToast(err instanceof ApiError ? err.message : 'Gagal menghitung panduan kebun.', 'error'),
  });

  useEffect(() => {
    if (farmId && !quickResult && !quickMutation.isPending) {
      quickMutation.mutate({ farmId, plotId });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [farmId]);

  const sessionsQuery = useQuery({
    queryKey: ['portable-sessions', farmId, tab],
    enabled: Boolean(farmId) && tab !== 'quick',
    queryFn: () =>
      apiRequest<{ data: PortableSession[] }>(
        `/portable-sampling/sessions?farm_id=${farmId}&sensor_domain=${tab}`,
      ).then((r) => r.data),
  });

  const sessions = sessionsQuery.data ?? [];
  const activeSession = sessions.find((s) => s.id === activeSessionId) ?? sessions[0] ?? null;

  useEffect(() => {
    if (sessions.length > 0 && (!activeSessionId || !sessions.some((s) => s.id === activeSessionId))) {
      setActiveSessionId(sessions[0].id);
    }
  }, [activeSessionId, sessions]);

  const createSessionMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ message: string; data: PortableSession }>('/portable-sampling/sessions', {
        method: 'POST',
        body: {
          farm_id: farmId,
          plot_id: plotId || null,
          sensor_domain: tab === 'quick' ? 'soil' : tab,
          sampling_pattern: newPattern,
          crop_name: cropName,
          plant_age_days: ageUnit === 'weeks' ? Number(ageValue) * 7 : Number(ageValue),
        },
      }),
    onSuccess: (res) => {
      setNewSessionOpen(false);
      setActiveSessionId(res.data.id);
      showToast(res.message, 'success');
      void queryClient.invalidateQueries({ queryKey: ['portable-sessions'] });
    },
    onError: (err) => showToast(err instanceof ApiError ? err.message : 'Gagal membuat titik ukur baru.', 'error'),
  });

  const recordPointMutation = useMutation({
    mutationFn: () => {
      if (!selectedPoint) {
        throw new Error('Pilih salah satu titik di peta terlebih dahulu.');
      }
      return apiRequest<{ message: string; data: PortableSession }>(`/portable-sampling/points/${selectedPoint.id}`, {
        method: 'POST',
        body: {
          readings: pointInputs,
          notes: pointNotes.trim() || null,
        },
      });
    },
    onSuccess: (res) => {
      setSelectedPoint(null);
      showToast(res.message, 'success');
      void queryClient.invalidateQueries({ queryKey: ['portable-sessions'] });
    },
    onError: (err) => showToast(err instanceof ApiError ? err.message : 'Gagal menyimpan hasil ukur.', 'error'),
  });

  const openPointEditor = (pt: PortablePoint, domain: 'soil' | 'water' | 'environment') => {
    setSelectedPoint(pt);
    setPointNotes(pt.notes ?? '');
    const existing = pt.readings ?? {};
    if (domain === 'soil') {
      setPointInputs({
        soil_moisture: existing.soil_moisture !== undefined ? String(existing.soil_moisture) : '55.0',
        soil_ph: existing.soil_ph !== undefined ? String(existing.soil_ph) : '6.3',
        soil_ec: existing.soil_ec !== undefined ? String(existing.soil_ec) : '1.5',
        soil_temperature: existing.soil_temperature !== undefined ? String(existing.soil_temperature) : '23.0',
      });
    } else if (domain === 'water') {
      setPointInputs({
        water_ph: existing.water_ph !== undefined ? String(existing.water_ph) : '6.2',
        water_ec: existing.water_ec !== undefined ? String(existing.water_ec) : '1.8',
        dissolved_oxygen: existing.dissolved_oxygen !== undefined ? String(existing.dissolved_oxygen) : '6.8',
      });
    } else {
      setPointInputs({
        air_temperature: existing.air_temperature !== undefined ? String(existing.air_temperature) : '25.0',
        air_humidity: existing.air_humidity !== undefined ? String(existing.air_humidity) : '72.0',
        light_intensity: existing.light_intensity !== undefined ? String(existing.light_intensity) : '34000',
      });
    }
  };

  const applyIdealPreset = (domain: 'soil' | 'water' | 'environment') => {
    if (domain === 'soil') {
      setPointInputs({ soil_moisture: '58.0', soil_ph: '6.4', soil_ec: '1.4', soil_temperature: '23.5' });
    } else if (domain === 'water') {
      setPointInputs({ water_ph: '6.2', water_ec: '1.7', dissolved_oxygen: '7.0' });
    } else {
      setPointInputs({ air_temperature: '25.5', air_humidity: '70.0', light_intensity: '36000' });
    }
  };

  const handleQuickSubmit = (e: FormEvent) => {
    e.preventDefault();
    quickMutation.mutate({});
  };

  const todayTasks = useMemo(() => {
    if (!quickResult) {
      return [];
    }
    const list: Array<{ step: string; title: string; detail: string; badgeCls: string }> = [
      {
        step: 'Pupuk',
        title: `Berikan ${quickResult.keputusan_pupuk.jenis_pupuk}`,
        detail: `Takaran ${quickResult.keputusan_pupuk.dosis_per_tanaman} · Total 1 blok: ${quickResult.keputusan_pupuk.estimasi_total_kebun}.`,
        badgeCls: 'bg-[#166534] text-white',
      },
    ];
    if (quickResult.keputusan_lahan.tindakan[0]) {
      list.push({
        step: 'Tanah',
        title: 'Perawatan Tanah & Penyiraman',
        detail: quickResult.keputusan_lahan.tindakan[0],
        badgeCls: 'bg-[#1e293b] text-white',
      });
    }
    if (quickResult.keputusan_air.tindakan[0]) {
      list.push({
        step: 'Air',
        title: 'Kualitas Air Siram / Nutrisi',
        detail: quickResult.keputusan_air.tindakan[0],
        badgeCls: 'bg-[#0369a1] text-white',
      });
    }
    if (quickResult.rekomendasi_organik[0]) {
      list.push({
        step: 'Organik',
        title: quickResult.rekomendasi_organik[0].aksi,
        detail: `Takaran: ${quickResult.rekomendasi_organik[0].takaran}.`,
        badgeCls: 'bg-[#3f6212] text-white',
      });
    }
    return list;
  }, [quickResult]);

  const buildShareText = () => {
    if (!quickResult) {
      return '';
    }
    const r = quickResult.ringkasan;
    const p = quickResult.keputusan_pupuk;
    return [
      `PANDUAN KERJA KEBUN HARI INI — APP AGRONEX`,
      `Kebun: ${r.farm_name} (${r.plot_name})`,
      `Tanaman: ${r.tanaman} · Umur ${r.usia_minggu} Minggu (${r.usia_hari} hari)`,
      `Kondisi Umum: ${r.status_keseluruhan}`,
      ``,
      `1) PUPUK: ${p.jenis_pupuk}`,
      `   • Takaran per pohon: ${p.dosis_per_tanaman}`,
      `   • Total 1 blok: ${p.estimasi_total_kebun}`,
      `   • Cara pemberian: ${p.cara_aplikasi}`,
      ``,
      `2) TANAH & SIRAM: ${quickResult.keputusan_lahan.tindakan[0] ?? '-'}`,
      `3) AIR: ${quickResult.keputusan_air.tindakan[0] ?? '-'}`,
      `4) CUACA & LOKASI: ${quickResult.keputusan_lingkungan.tindakan[0] ?? '-'}`,
      `5) SARAN ORGANIK: ${quickResult.rekomendasi_organik[0]?.aksi ?? '-'} (${quickResult.rekomendasi_organik[0]?.takaran ?? '-'})`,
      `6) JAGA TANAH JANGKA PANJANG: ${quickResult.rekomendasi_regeneratif[0]?.aksi ?? '-'}`,
    ].join('\n');
  };

  const handleCopyDecision = async () => {
    const text = buildShareText();
    if (!text) {
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      showToast('Panduan kerja kebun berhasil disalin! Tinggal tempel di grup WhatsApp.', 'success');
    } catch {
      showToast('Gunakan tombol Bagikan ke WhatsApp di sampingnya.', 'error');
    }
  };

  const buildSpokenDecision = () => {
    if (!quickResult) {
      return '';
    }
    const r = quickResult.ringkasan;
    const p = quickResult.keputusan_pupuk;
    return [
      `Panduan kerja kebun hari ini untuk ${r.tanaman}, umur ${r.usia_minggu} minggu, di ${r.farm_name}, ${r.plot_name}.`,
      `Status umum: ${r.status_keseluruhan}.`,
      `Keputusan pupuk: gunakan ${p.jenis_pupuk}, takaran ${p.dosis_per_tanaman}, total satu blok ${p.estimasi_total_kebun}.`,
      `Cara pemberian: ${p.cara_aplikasi}. Waktu terbaik: ${p.waktu_terbaik}.`,
      quickResult.keputusan_lahan.tindakan[0] ? `Perawatan tanah: ${quickResult.keputusan_lahan.tindakan[0]}` : '',
      quickResult.keputusan_air.tindakan[0] ? `Kondisi air: ${quickResult.keputusan_air.tindakan[0]}` : '',
      quickResult.rekomendasi_organik[0]
        ? `Saran organik: ${quickResult.rekomendasi_organik[0].aksi}, takaran ${quickResult.rekomendasi_organik[0].takaran}.`
        : '',
    ]
      .filter(Boolean)
      .join(' ');
  };

  const handleVoiceCommand = () => {
    if (isListening) {
      stopListening();
      return;
    }

    startListening((rawText) => {
      const lower = rawText.toLowerCase();
      let detectedCrop = cropName;
      if (lower.includes('cabai') || lower.includes('cabe')) detectedCrop = 'Cabai Merah';
      else if (lower.includes('tomat')) detectedCrop = 'Tomat';
      else if (lower.includes('bawang')) detectedCrop = 'Bawang Merah';
      else if (lower.includes('padi')) detectedCrop = 'Padi';
      else if (lower.includes('melon')) detectedCrop = 'Melon';
      else if (lower.includes('jagung')) detectedCrop = 'Jagung Manis';

      let detectedAgeVal = ageValue;
      let detectedAgeUnit: 'weeks' | 'days' = ageUnit;
      const weekMatch = lower.match(/(\d+)\s*minggu/);
      const dayMatch = lower.match(/(\d+)\s*(hari|hst)/);
      if (weekMatch) {
        detectedAgeVal = weekMatch[1];
        detectedAgeUnit = 'weeks';
      } else if (dayMatch) {
        detectedAgeVal = dayMatch[1];
        detectedAgeUnit = 'days';
      }

      let detectedPop = plantCount;
      const popMatch = lower.match(/(\d[\d.,]*)\s*(pohon|tanaman|batang)/);
      if (popMatch) {
        const cleanDigits = popMatch[1].replace(/[.,]/g, '');
        if (Number(cleanDigits) > 0) {
          detectedPop = cleanDigits;
        }
      }

      setCropName(detectedCrop);
      setAgeValue(detectedAgeVal);
      setAgeUnit(detectedAgeUnit);
      setPlantCount(detectedPop);

      showToast(`Suara terbaca: "${rawText}"`, 'success');
      quickMutation.mutate({
        cropName: detectedCrop,
        ageValue: detectedAgeVal,
        ageUnit: detectedAgeUnit,
        plantCount: detectedPop,
      });
      speak(
        `Baik, menghitung panduan untuk ${detectedCrop} umur ${detectedAgeVal} ${detectedAgeUnit === 'weeks' ? 'minggu' : 'hari'}.`,
      );
    });
  };

  const handleShareWhatsApp = () => {
    const text = buildShareText();
    if (!text) {
      return;
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const nextPendingPoint = activeSession?.points.find((pt) => pt.condition_flag === 'pending') ?? null;
  const sessionProgressPct = activeSession
    ? Math.round((activeSession.recorded_points / Math.max(1, activeSession.target_points)) * 100)
    : 0;
  const completedTasksCount = Object.values(checkedTasks).filter(Boolean).length;
  const domainFriendlyName = tab === 'soil' ? 'Tanah' : tab === 'water' ? 'Air' : 'Cuaca & Lokasi';

  return (
    <div className="space-y-5 sm:space-y-6 pb-4">
      {/* HERO SOLID FOREST GREEN — TANPA NEON & TANPA GRADIEN */}
      <section className="rounded-[24px] bg-[#166534] text-white p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-white text-[#14532d] text-[11px] font-extrabold tracking-wide">
              <Star className="w-3.5 h-3.5 fill-[#14532d]" /> MENU UTAMA PETANI
            </span>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight leading-snug">
              Panduan Kerja Kebun Hari Ini
            </h1>
            <p className="text-xs sm:text-sm text-green-100 max-w-2xl leading-relaxed">
              Pilih <strong>tanaman</strong> dan <strong>umur tanam</strong> — sistem langsung menghitungkan{' '}
              <strong>takaran gram pupuk</strong> dan <strong>langkah kerja hari ini</strong> dari seluruh sensor kebun.
            </p>
          </div>

          <Link
            to="/recommendations"
            className="tap-scale touch-target inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#14532d] hover:bg-[#0f3f22] border border-white/25 text-xs sm:text-sm font-bold text-white self-start sm:self-center shrink-0"
          >
            <Sparkles className="w-4 h-4" /> Analisa Lengkap (ACRE) <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>

      {/* NATIVE SEGMENTED TAB BAR SOLID */}
      <div
        role="tablist"
        aria-label="Pilih jenis panduan kebun"
        className="native-card rounded-2xl p-1.5 flex sm:grid sm:grid-cols-4 gap-1.5 overflow-x-auto no-scrollbar"
      >
        {[
          { id: 'quick' as MainTab, title: 'Keputusan Hari Ini', sub: 'Pupuk & Saran', icon: Zap },
          { id: 'soil' as MainTab, title: 'Cek Tanah', sub: 'Soil Portable', icon: Sprout },
          { id: 'water' as MainTab, title: 'Cek Air', sub: 'Water Portable', icon: Droplets },
          { id: 'environment' as MainTab, title: 'Cek Cuaca', sub: 'Lingkungan Portable', icon: CloudSun },
        ].map(({ id, title, sub, icon: Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              role="tab"
              aria-selected={active}
              type="button"
              onClick={() => setTab(id)}
              className={`tap-scale min-h-[52px] min-w-[152px] sm:min-w-0 flex-1 flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-left cursor-pointer transition-all shrink-0 ${
                active
                  ? 'bg-[#166534] text-white'
                  : 'bg-transparent text-slate-800 hover:bg-slate-100'
              }`}
            >
              <span
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  active ? 'bg-white/15 text-white' : 'bg-[#e8f0eb] text-[#166534]'
                }`}
              >
                <Icon className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-extrabold leading-tight truncate">{title}</p>
                <p className={`text-[11px] leading-tight truncate mt-0.5 ${active ? 'text-green-100' : 'text-slate-600'}`}>
                  {sub}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* ==================== TAB 1: KEPUTUSAN HARI INI ==================== */}
      {tab === 'quick' && (
        <div className="space-y-5">
          {/* LANGKAH 1: FORM INPUT HUMAN-FIRST */}
          <form onSubmit={handleQuickSubmit} className="native-card rounded-[24px] p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-8 h-8 rounded-full bg-[#166534] text-white text-sm font-extrabold flex items-center justify-center shrink-0">
                  1
                </span>
                <div>
                  <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                    Kondisi Kebun Anda Sekarang
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600">
                    Ketuk pilihan di bawah — data sensor otomatis digabungkan.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {sttSupported && (
                  <button
                    type="button"
                    onClick={handleVoiceCommand}
                    className={`tap-scale touch-target inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold border cursor-pointer ${
                      isListening
                        ? 'bg-[#b91c1c] text-white border-[#991b1b]'
                        : 'bg-[#e8f0eb] hover:bg-[#d8e6dd] text-[#14532d] border-[#86a892]'
                    }`}
                  >
                    {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                    {isListening ? 'Mendengarkan... (Ketuk Stop)' : 'Ucapkan Kondisi'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowCustomInput((v) => !v)}
                  className="tap-scale touch-target inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-xs font-bold text-slate-800 cursor-pointer"
                >
                  <SlidersHorizontal className="w-4 h-4" />
                  {showCustomInput ? 'Tutup Input Bebas' : 'Tulis Tanaman / Umur Lain'}
                </button>
              </div>
            </div>

            {/* Kebun & Blok */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="select-farm"
                  className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700 mb-1.5"
                >
                  <MapPin className="w-4 h-4 text-[#166534] shrink-0" />
                  <span>Di kebun mana?</span>
                </label>
                <select
                  id="select-farm"
                  value={farmId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    const found = farms.find((f) => f.id === nextId);
                    const nextPlot = found?.plots?.[0]?.id ?? '';
                    setFarmId(nextId);
                    setPlotId(nextPlot);
                    quickMutation.mutate({ farmId: nextId, plotId: nextPlot });
                  }}
                  className="w-full min-h-[48px] rounded-xl border-2 border-slate-300 focus:border-[#166534] bg-white px-4 py-2.5 text-sm font-bold text-slate-900"
                >
                  {farms.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="select-plot"
                  className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700 mb-1.5"
                >
                  <Grid2x2 className="w-4 h-4 text-[#166534] shrink-0" />
                  <span>Bagian blok / petak mana?</span>
                </label>
                <select
                  id="select-plot"
                  value={plotId}
                  onChange={(e) => {
                    const nextPlot = e.target.value;
                    setPlotId(nextPlot);
                    quickMutation.mutate({ plotId: nextPlot });
                  }}
                  className="w-full min-h-[48px] rounded-xl border-2 border-slate-300 focus:border-[#166534] bg-white px-4 py-2.5 text-sm font-bold text-slate-900"
                >
                  <option value="">Seluruh Kebun</option>
                  {activePlots.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Pilihan 1-Ketuk Tanaman */}
            <div>
              <p className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700 mb-2">
                <Sprout className="w-4 h-4 text-[#166534] shrink-0" />
                <span>Sedang tanam apa?</span>
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                {QUICK_CROPS.map(({ name, icon: CropIcon }) => {
                  const active = cropName === name;
                  return (
                    <button
                      key={name}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setCropName(name);
                        quickMutation.mutate({ cropName: name });
                      }}
                      className={`tap-scale min-h-[48px] flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-sm font-bold border-2 cursor-pointer transition-all ${
                        active
                          ? 'bg-[#166534] text-white border-[#166534]'
                          : 'bg-white text-slate-800 border-slate-300 hover:border-[#166534] hover:bg-[#f5f8f6]'
                      }`}
                    >
                      <CropIcon
                        className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-[#166534]'}`}
                        aria-hidden="true"
                      />
                      <span className="truncate">{name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Pilihan 1-Ketuk Umur & Populasi */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div>
                <p className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700 mb-2">
                  <CalendarDays className="w-4 h-4 text-[#166534] shrink-0" />
                  <span>Sudah berapa lama ditanam?</span>
                </p>
                <div className="grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-5 gap-2">
                  {QUICK_AGES.map((opt) => {
                    const active = ageValue === opt.value && ageUnit === opt.unit;
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setAgeValue(opt.value);
                          setAgeUnit(opt.unit);
                          quickMutation.mutate({ ageValue: opt.value, ageUnit: opt.unit });
                        }}
                        className={`tap-scale min-h-[54px] px-2.5 py-2 rounded-xl border-2 text-center cursor-pointer transition-all ${
                          active
                            ? 'bg-[#e8f0eb] border-[#166534] text-[#14532d]'
                            : 'bg-white border-slate-300 text-slate-800 hover:border-[#166534]'
                        }`}
                      >
                        <p className="text-xs sm:text-sm font-extrabold leading-tight">{opt.label}</p>
                        <p className="text-[11px] text-slate-600 mt-0.5 leading-tight">{opt.sub}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700 mb-2">
                  <Trees className="w-4 h-4 text-[#166534] shrink-0" />
                  <span>Kira-kira berapa banyak pohon?</span>
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {QUICK_POPULATIONS.map((pop) => {
                    const active = plantCount === pop.value;
                    return (
                      <button
                        key={pop.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setPlantCount(pop.value);
                          quickMutation.mutate({ plantCount: pop.value });
                        }}
                        className={`tap-scale min-h-[54px] px-2.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold border-2 cursor-pointer transition-all num-tabular ${
                          active
                            ? 'bg-[#e8f0eb] border-[#166534] text-[#14532d]'
                            : 'bg-white border-slate-300 text-slate-800 hover:border-[#166534]'
                        }`}
                      >
                        {pop.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Input Bebas Opsional */}
            {showCustomInput && (
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="custom-crop" className="block text-xs font-bold text-slate-700 mb-1.5">
                    Nama Tanaman Lain
                  </label>
                  <input
                    id="custom-crop"
                    type="text"
                    required
                    value={cropName}
                    onChange={(e) => setCropName(e.target.value)}
                    placeholder="Contoh: Kentang / Kubis"
                    className="w-full min-h-[44px] rounded-xl border-2 border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold"
                  />
                </div>
                <div>
                  <label htmlFor="custom-age" className="block text-xs font-bold text-slate-700 mb-1.5">
                    Umur Tanam
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="custom-age"
                      type="number"
                      min="0"
                      required
                      value={ageValue}
                      onChange={(e) => setAgeValue(e.target.value)}
                      className="w-24 min-h-[44px] rounded-xl border-2 border-slate-300 bg-white px-3 py-2 text-sm font-bold text-center num-tabular"
                    />
                    <select
                      aria-label="Satuan umur tanam"
                      value={ageUnit}
                      onChange={(e) => setAgeUnit(e.target.value as 'weeks' | 'days')}
                      className="flex-1 min-h-[44px] rounded-xl border-2 border-slate-300 bg-white px-3 py-2 text-sm font-semibold"
                    >
                      <option value="weeks">Minggu</option>
                      <option value="days">Hari</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label htmlFor="custom-pop" className="block text-xs font-bold text-slate-700 mb-1.5">
                    Jumlah Pohon
                  </label>
                  <input
                    id="custom-pop"
                    type="number"
                    min="1"
                    value={plantCount}
                    onChange={(e) => setPlantCount(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border-2 border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold num-tabular"
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/80">
              <p
                role="status"
                aria-live="polite"
                className="flex items-center gap-2 text-xs sm:text-sm text-slate-700 font-medium"
              >
                {quickMutation.isPending ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-[#166534] shrink-0" />
                    <span>Sedang memperbarui panduan dari semua sensor kebun...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-[#166534] shrink-0" />
                    <span>Panduan di bawah otomatis mengikuti pilihan Anda.</span>
                  </>
                )}
              </p>
              <button
                type="submit"
                disabled={!farmId || quickMutation.isPending}
                className="tap-scale touch-target inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#166534] hover:bg-[#14532d] text-white text-sm font-bold cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${quickMutation.isPending ? 'animate-spin' : ''}`} />
                {quickMutation.isPending ? 'Menghitung...' : 'Perbarui Panduan'}
              </button>
            </div>
          </form>

          {/* SKELETON LOADER */}
          {!quickResult && (farmsQuery.isLoading || quickMutation.isPending) && (
            <div className="space-y-4 animate-pulse" aria-busy="true" aria-label="Memuat panduan kebun">
              <div className="h-28 rounded-[24px] bg-slate-200" />
              <div className="h-56 rounded-[24px] bg-white border border-slate-200" />
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="h-44 rounded-2xl bg-white border border-slate-200" />
                <div className="h-44 rounded-2xl bg-white border border-slate-200" />
                <div className="h-44 rounded-2xl bg-white border border-slate-200" />
              </div>
            </div>
          )}

          {/* LANGKAH 2: HASIL PANDUAN SOLID & PADAT */}
          {quickResult && (
            <div className="space-y-5">
              {/* BANNER KESIMPULAN 1 KALIMAT */}
              <section
                aria-label="Ringkasan kondisi kebun"
                className={`rounded-[24px] p-5 sm:p-6 border-2 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                  quickResult.ringkasan.jumlah_peringatan > 0
                    ? 'bg-[#fef7e6] border-[#b45309] text-slate-900'
                    : 'bg-[#e8f0eb] border-[#166534] text-slate-900'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-3 py-1 rounded-md bg-white border border-slate-300 text-slate-900 text-xs font-extrabold num-tabular">
                      {quickResult.ringkasan.tanaman} · Umur {quickResult.ringkasan.usia_minggu} Minggu (
                      {quickResult.ringkasan.usia_hari} hari)
                    </span>
                    <span className="px-3 py-1 rounded-md bg-[#166534] text-white text-xs font-bold">
                      Tahap: {quickResult.ringkasan.fase_tumbuh}
                    </span>
                  </div>
                  <h2 className="text-lg sm:text-xl font-extrabold leading-snug text-slate-900">
                    {quickResult.ringkasan.jumlah_peringatan > 0
                      ? `Perhatian: Ada ${quickResult.ringkasan.jumlah_peringatan} hal di kebun yang perlu segera dibenahi hari ini.`
                      : 'Kabar Baik! Kondisi kebun Anda aman dan siap dipupuk sesuai takaran di bawah.'}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                    <strong>{quickResult.ringkasan.farm_name}</strong> ({quickResult.ringkasan.plot_name}) · Dihitung
                    dari{' '}
                    <strong className="num-tabular">{quickResult.ringkasan.sumber_data.iot_parameters_count} sensor</strong>{' '}
                    dan{' '}
                    <strong className="num-tabular">
                      {Object.keys(quickResult.ringkasan.sumber_data.portable_sessions).length} cek alat portable
                    </strong>
                    .
                  </p>
                </div>

                <div className="flex flex-wrap md:flex-col gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => (isSpeaking ? stopSpeaking() : speak(buildSpokenDecision()))}
                    className={`tap-scale touch-target flex-1 md:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-extrabold cursor-pointer ${
                      isSpeaking
                        ? 'bg-[#b91c1c] hover:bg-[#991b1b] text-white'
                        : 'bg-slate-900 hover:bg-slate-800 text-white'
                    }`}
                  >
                    {isSpeaking ? (
                      <>
                        <Square className="w-3.5 h-3.5 fill-white" /> Hentikan Suara
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-4 h-4" /> Dengarkan Panduan
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleShareWhatsApp}
                    className="tap-scale touch-target flex-1 md:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#166534] hover:bg-[#14532d] text-white text-sm font-extrabold cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4" /> Bagikan ke WhatsApp
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyDecision()}
                    className="tap-scale touch-target flex-1 md:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-900 border border-slate-300 text-xs sm:text-sm font-bold cursor-pointer"
                  >
                    <Copy className="w-4 h-4" /> Salin Panduan
                  </button>
                </div>
              </section>

              {/* IPAD SPLIT-VIEW: KARTU PUPUK (7 KOLOM) + DAFTAR KERJA HARI INI (5 KOLOM) BERDAMPINGAN DI IPAD/DESKTOP */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
              {/* KARTU UTAMA #1: TAKARAN PUPUK HARI INI */}
              <section className="xl:col-span-7 native-card rounded-[24px] border-2 border-[#166534] p-5 sm:p-6 space-y-5">
                <div className="flex items-center gap-3">
                  <span className="w-11 h-11 rounded-xl bg-[#166534] text-white flex items-center justify-center shrink-0">
                    <FlaskConical className="w-6 h-6" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-[#166534]">
                      Keputusan Pupuk Hari Ini
                    </p>
                    <h3 className="text-lg sm:text-xl font-black text-slate-900 leading-snug">
                      {quickResult.keputusan_pupuk.jenis_pupuk}
                    </h3>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="rounded-2xl bg-[#166534] text-white p-4 sm:p-5">
                    <p className="text-xs font-bold text-green-100">Takaran untuk 1 Pohon</p>
                    <p className="text-2xl sm:text-3xl font-black mt-1 num-tabular">
                      {quickResult.keputusan_pupuk.dosis_per_tanaman}
                    </p>
                    <p className="text-xs text-green-100 mt-1">
                      Sesuai tahap {quickResult.ringkasan.fase_tumbuh.toLowerCase()}
                    </p>
                  </div>

                  <div className="rounded-2xl bg-[#e8f0eb] border-2 border-[#c3d6ca] text-[#14532d] p-4 sm:p-5">
                    <p className="text-xs font-bold text-[#166534]">Total Pupuk Disiapkan (1 Blok)</p>
                    <p className="text-2xl sm:text-3xl font-black mt-1 num-tabular">
                      {quickResult.keputusan_pupuk.estimasi_total_kebun}
                    </p>
                    <p className="text-xs text-slate-700 mt-1">
                      Otomatis dihitung dari jumlah pohon Anda
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-sm">
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
                    <p className="text-xs font-extrabold text-[#166534] uppercase tracking-wide flex items-center gap-1.5">
                      <Hand className="w-4 h-4 shrink-0" /> Cara Memberikan ke Tanaman
                    </p>
                    <p className="text-slate-800 leading-relaxed font-medium">
                      {quickResult.keputusan_pupuk.cara_aplikasi}
                    </p>
                  </div>
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
                    <p className="text-xs font-extrabold text-[#166534] uppercase tracking-wide flex items-center gap-1.5">
                      <CalendarClock className="w-4 h-4 shrink-0" /> Waktu Terbaik
                    </p>
                    <p className="text-slate-800 leading-relaxed font-medium">
                      {quickResult.keputusan_pupuk.waktu_terbaik} ({quickResult.keputusan_pupuk.frekuensi})
                    </p>
                  </div>
                </div>

                {quickResult.keputusan_pupuk.catatan_penyesuaian.length > 0 && (
                  <div className="p-4 rounded-2xl bg-[#fef7e6] border-2 border-[#b45309] text-sm text-slate-900 flex items-start gap-2.5">
                    <AlertTriangle className="w-5 h-5 text-[#b45309] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-extrabold text-[#78350f]">Catatan Penting dari Alat Ukur:</p>
                      <p className="mt-0.5 leading-relaxed">
                        {quickResult.keputusan_pupuk.catatan_penyesuaian.join(' ')}
                      </p>
                    </div>
                  </div>
                )}
              </section>

              {/* KARTU #2: DAFTAR KERJA HARI INI */}
              <section className="xl:col-span-5 native-card rounded-[24px] p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                      <ClipboardCheck className="w-5 h-5" />
                    </span>
                    <div>
                      <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
                        Daftar Kerja Hari Ini
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-600 num-tabular">
                        Ketuk tiap baris jika selesai · {completedTasksCount}/{todayTasks.length} selesai
                      </p>
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {todayTasks.map((task, idx) => {
                    const done = Boolean(checkedTasks[idx]);
                    return (
                      <button
                        key={idx}
                        type="button"
                        role="checkbox"
                        aria-checked={done}
                        onClick={() => setCheckedTasks((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                        className={`tap-scale w-full min-h-[64px] flex items-start gap-3.5 p-4 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                          done
                            ? 'bg-[#e8f0eb] border-[#166534]'
                            : 'bg-white border-slate-200 hover:border-[#166534]'
                        }`}
                      >
                        <span
                          className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 border-2 font-extrabold text-xs ${
                            done
                              ? 'bg-[#166534] border-[#166534] text-white'
                              : 'bg-slate-50 border-slate-300 text-slate-800'
                          }`}
                        >
                          {done ? <Check className="w-4 h-4 stroke-[3]" /> : idx + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`px-2.5 py-0.5 rounded-md text-[11px] font-extrabold ${task.badgeCls}`}>
                              {task.step}
                            </span>
                            <p
                              className={`text-sm font-extrabold ${
                                done ? 'line-through text-slate-500' : 'text-slate-900'
                              }`}
                            >
                              {task.title}
                            </p>
                          </div>
                          <p
                            className={`text-xs sm:text-sm mt-1 leading-relaxed ${
                              done ? 'line-through text-slate-500' : 'text-slate-700'
                            }`}
                          >
                            {task.detail}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
              </div>

              {/* KARTU #3: KONDISI TANAH, AIR & CUACA (3 KOLOM RAPIH DI IPAD) */}
              <div className="space-y-3">
                <h3 className="text-base sm:text-lg font-extrabold text-slate-900 px-1">
                  Ringkasan Kondisi Kebun (Tanah, Air &amp; Cuaca)
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {[
                    {
                      title: 'Kondisi Tanah',
                      icon: Sprout,
                      iconBg: 'bg-[#166534] text-white',
                      checkCls: 'text-[#166534]',
                      warnings: quickResult.keputusan_lahan.warnings,
                      readings: [
                        quickResult.keputusan_lahan.kelembapan_tanah !== null
                          ? { key: 'soil_moisture', label: 'Kadar Air Tanah', val: quickResult.keputusan_lahan.kelembapan_tanah, unit: '%' }
                          : null,
                        quickResult.keputusan_lahan.ph_tanah !== null
                          ? { key: 'soil_ph', label: 'Keasaman (pH)', val: quickResult.keputusan_lahan.ph_tanah, unit: '' }
                          : null,
                        quickResult.keputusan_lahan.ec_tanah !== null
                          ? { key: 'soil_ec', label: 'Kandungan Hara', val: quickResult.keputusan_lahan.ec_tanah, unit: '' }
                          : null,
                      ].filter(Boolean) as Array<{ key: string; label: string; val: number; unit: string }>,
                      actions: quickResult.keputusan_lahan.tindakan,
                      portableTab: 'soil' as MainTab,
                      portableCta: 'Buka Peta Cek Tanah →',
                    },
                    {
                      title: 'Kondisi Air Siram',
                      icon: Droplets,
                      iconBg: 'bg-[#0369a1] text-white',
                      checkCls: 'text-[#0369a1]',
                      warnings: quickResult.keputusan_air.warnings,
                      readings: [
                        quickResult.keputusan_air.ph_air !== null
                          ? { key: 'water_ph', label: 'Keasaman Air (pH)', val: quickResult.keputusan_air.ph_air, unit: '' }
                          : null,
                        quickResult.keputusan_air.ec_air !== null
                          ? { key: 'water_ec', label: 'Kepekatan Pupuk Air', val: quickResult.keputusan_air.ec_air, unit: '' }
                          : null,
                      ].filter(Boolean) as Array<{ key: string; label: string; val: number; unit: string }>,
                      actions: quickResult.keputusan_air.tindakan,
                      portableTab: 'water' as MainTab,
                      portableCta: 'Buka Cek Air Portable →',
                    },
                    {
                      title: 'Cuaca & Lokasi',
                      icon: CloudSun,
                      iconBg: 'bg-[#b45309] text-white',
                      checkCls: 'text-[#b45309]',
                      warnings: quickResult.keputusan_lingkungan.warnings,
                      readings: [
                        quickResult.keputusan_lingkungan.suhu_udara !== null
                          ? { key: 'air_temperature', label: 'Suhu Udara', val: quickResult.keputusan_lingkungan.suhu_udara, unit: ' °C' }
                          : null,
                        quickResult.keputusan_lingkungan.kelembapan_udara !== null
                          ? { key: 'air_humidity', label: 'Kelembapan Udara', val: quickResult.keputusan_lingkungan.kelembapan_udara, unit: '%' }
                          : null,
                      ].filter(Boolean) as Array<{ key: string; label: string; val: number; unit: string }>,
                      actions: quickResult.keputusan_lingkungan.tindakan,
                      portableTab: 'environment' as MainTab,
                      portableCta: 'Buka Cek Cuaca Lapangan →',
                    },
                  ].map((card) => {
                    const Icon = card.icon;
                    const pill = statusPill(card.warnings.length);
                    return (
                      <article
                        key={card.title}
                        className="native-card rounded-[24px] p-5 flex flex-col justify-between gap-4"
                      >
                        <div className="space-y-3.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <span className={`w-10 h-10 rounded-xl flex items-center justify-center ${card.iconBg}`}>
                                <Icon className="w-5 h-5" />
                              </span>
                              <h4 className="text-base font-extrabold text-slate-900">{card.title}</h4>
                            </div>
                            <span className={`px-2.5 py-1 rounded-md text-[11px] font-extrabold border ${pill.cls}`}>
                              {pill.text}
                            </span>
                          </div>

                          {card.readings.length > 0 && (
                            <div className="space-y-2">
                              {card.readings.map((r) => {
                                const meaning = describeMetricPlain(r.key, r.val);
                                return (
                                  <div
                                    key={r.key}
                                    className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                                  >
                                    <span className="font-semibold text-slate-700">{r.label}</span>
                                    <span className="flex items-center gap-1.5 num-tabular">
                                      <strong className="text-slate-900">
                                        {r.val}
                                        {r.unit}
                                      </strong>
                                      <span className={`px-2 py-0.5 rounded-md text-[11px] font-extrabold border ${meaning.tone}`}>
                                        {meaning.word}
                                      </span>
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          <div className="space-y-2 pt-1">
                            <p className="text-[11px] font-extrabold uppercase tracking-wide text-slate-600">
                              Saran yang Harus Dilakukan:
                            </p>
                            <ul className="space-y-2 text-xs sm:text-sm text-slate-700 leading-relaxed">
                              {card.actions.map((t, i) => (
                                <li key={i} className="flex items-start gap-2">
                                  <CheckCircle2 className={`w-4 h-4 ${card.checkCls} shrink-0 mt-0.5`} />
                                  <span>{t}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => setTab(card.portableTab)}
                          className="tap-scale touch-target w-full py-2.5 px-3.5 rounded-xl bg-slate-100 hover:bg-[#e8f0eb] border border-slate-300 hover:border-[#166534] text-xs sm:text-sm font-extrabold text-[#14532d] flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          {card.portableCta}
                        </button>
                      </article>
                    );
                  })}
                </div>
              </div>

              {/* KARTU #4: SARAN ORGANIK & REGENERATIF (2 KOLOM DI IPAD & DESKTOP) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <section className="bg-[#eef3ee] rounded-[24px] border border-[#c3d6ca] p-5 sm:p-6 space-y-3.5">
                  <div className="flex items-center gap-3">
                    <span className="w-10 h-10 rounded-xl bg-[#166534] text-white flex items-center justify-center shrink-0">
                      <Leaf className="w-5 h-5" />
                    </span>
                    <div>
                      <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
                        Saran Pupuk &amp; Perawatan Organik
                      </h3>
                      <p className="text-xs text-slate-700">Bahan alami agar akar sehat &amp; hemat pupuk kimia</p>
                    </div>
                  </div>
                  <div className="space-y-2.5">
                    {quickResult.rekomendasi_organik.map((item, idx) => (
                      <div key={idx} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1.5">
                        <p className="text-sm font-extrabold text-slate-900">
                          {idx + 1}. {item.aksi}
                        </p>
                        <p className="inline-block px-2.5 py-1 rounded-md bg-[#e8f0eb] text-[#14532d] text-xs font-extrabold">
                          Takaran: {item.takaran}
                        </p>
                        <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">{item.manfaat}</p>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="bg-[#eff2f5] rounded-[24px] border border-slate-300 p-5 sm:p-6 space-y-3.5">
                  <div className="flex items-center gap-3">
                    <span className="w-10 h-10 rounded-xl bg-slate-800 text-white flex items-center justify-center shrink-0">
                      <Sprout className="w-5 h-5" />
                    </span>
                    <div>
                      <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
                        Saran Regeneratif (Jaga Kesuburan Tanah)
                      </h3>
                      <p className="text-xs text-slate-700">Kebiasaan baik agar panen berikutnya semakin subur</p>
                    </div>
                  </div>
                  <div className="space-y-2.5">
                    {quickResult.rekomendasi_regeneratif.map((item, idx) => (
                      <div key={idx} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1">
                        <p className="text-sm font-extrabold text-slate-900">
                          {idx + 1}. {item.aksi}
                        </p>
                        <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">{item.detail}</p>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 2-4: CEK ALAT PORTABLE (SOLID) ==================== */}
      {tab !== 'quick' && (
        <div className="space-y-5">
          {/* Panduan 3 Langkah Ringkas */}
          <div className="rounded-[24px] bg-[#e8f0eb] border border-[#c3d6ca] p-4 sm:p-5">
            <p className="text-xs font-extrabold text-[#14532d] uppercase tracking-wide flex items-center gap-1.5 mb-3">
              <HelpCircle className="w-4 h-4 text-[#166534]" /> Cara Pakai Cek {domainFriendlyName} Portable
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs sm:text-sm text-slate-800">
              <div className="bg-white rounded-2xl p-3.5 border border-slate-200 flex items-start gap-2.5">
                <span className="w-6 h-6 rounded-full bg-[#166534] text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                  1
                </span>
                <span>
                  Bawa alat ukur portable, lalu jalan mengikuti urutan titik <strong>T1, T2, T3…</strong>
                </span>
              </div>
              <div className="bg-white rounded-2xl p-3.5 border border-slate-200 flex items-start gap-2.5">
                <span className="w-6 h-6 rounded-full bg-[#166534] text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                  2
                </span>
                <span>
                  <strong>Ketuk bulatan titik</strong> di peta, lalu ketik angka yang tampil di alat ukur Anda.
                </span>
              </div>
              <div className="bg-white rounded-2xl p-3.5 border border-slate-200 flex items-start gap-2.5">
                <span className="w-6 h-6 rounded-full bg-[#166534] text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                  3
                </span>
                <span>
                  Sistem otomatis menandai <strong>titik bermasalah</strong> dan memberi tahu solusinya.
                </span>
              </div>
            </div>
          </div>

          {/* Kontrol Pilih Kebun & Sesi */}
          <div className="native-card rounded-[24px] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[220px]">
              <select
                aria-label="Pilih kebun"
                value={farmId}
                onChange={(e) => setFarmId(e.target.value)}
                className="min-h-[44px] rounded-xl border-2 border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-bold text-slate-900"
              >
                {farms.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>

              {sessions.length > 0 && (
                <select
                  aria-label="Pilih sesi survei"
                  value={activeSession?.id ?? ''}
                  onChange={(e) => setActiveSessionId(e.target.value)}
                  className="min-h-[44px] rounded-xl border-2 border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-bold text-slate-900 max-w-full sm:max-w-xs"
                >
                  {sessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title} ({s.recorded_points}/{s.target_points} titik)
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              {activeSession && nextPendingPoint && (
                <button
                  type="button"
                  onClick={() => openPointEditor(nextPendingPoint, activeSession.sensor_domain)}
                  className="tap-scale touch-target flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#b45309] hover:bg-[#92400e] text-white text-xs sm:text-sm font-extrabold cursor-pointer"
                >
                  <Crosshair className="w-4 h-4" />
                  Ukur Titik {nextPendingPoint.point_label} →
                </button>
              )}
              <button
                type="button"
                onClick={() => setNewSessionOpen(true)}
                className="tap-scale touch-target flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#166534] hover:bg-[#14532d] text-white text-xs sm:text-sm font-bold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Buat Peta Baru
              </button>
            </div>
          </div>

          {!activeSession ? (
            <div className="native-card rounded-[24px] p-8 text-center space-y-3">
              <Crosshair className="w-12 h-12 text-[#166534] mx-auto" />
              <p className="text-lg font-extrabold text-slate-900">Belum ada peta cek {domainFriendlyName}</p>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                Ketuk tombol di bawah agar sistem otomatis menentukan 5, 9, 16, atau 25 titik pengecekan di blok kebun
                Anda.
              </p>
              <button
                type="button"
                onClick={() => setNewSessionOpen(true)}
                className="tap-scale touch-target inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#166534] hover:bg-[#14532d] text-white text-sm font-bold cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Buat Peta Titik Sekarang
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* KIRI: PETA TITIK BLOK (SOLID MATTE) */}
              <section className="lg:col-span-7 native-card rounded-[24px] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base sm:text-lg font-extrabold text-slate-900">{activeSession.title}</h2>
                    <p className="text-xs sm:text-sm text-slate-600">
                      Ketuk bulatan <strong>T1–T{activeSession.target_points}</strong> untuk mencatat hasil alat ukur.
                    </p>
                  </div>
                  <span className="px-3.5 py-1.5 rounded-md text-xs font-extrabold bg-[#e8f0eb] text-[#14532d] num-tabular">
                    {activeSession.recorded_points}/{activeSession.target_points} Titik ({sessionProgressPct}%)
                  </span>
                </div>

                <div
                  role="progressbar"
                  aria-valuenow={sessionProgressPct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Progres pengukuran titik blok"
                  className="h-2.5 rounded-full bg-slate-200 overflow-hidden"
                >
                  <div
                    className="h-full rounded-full bg-[#166534] transition-all duration-300"
                    style={{ width: `${sessionProgressPct}%` }}
                  />
                </div>

                <div
                  className="relative w-full h-[360px] md:h-[430px] lg:h-[440px] rounded-2xl overflow-hidden border-2 border-[#86a892]"
                  style={{
                    backgroundColor: '#edf2ee',
                    backgroundImage:
                      'linear-gradient(to right, rgba(22,101,52,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(22,101,52,0.12) 1px, transparent 1px)',
                    backgroundSize: '30px 30px',
                  }}
                >
                  <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full" aria-hidden="true">
                    <rect
                      x="6"
                      y="7"
                      width="88"
                      height="86"
                      rx="4"
                      fill="rgba(22, 101, 52, 0.08)"
                      stroke="#166534"
                      strokeWidth="0.9"
                      strokeDasharray="2.5 1.5"
                    />
                    <polyline
                      points={activeSession.points.map((p) => `${p.rel_x},${p.rel_y}`).join(' ')}
                      fill="none"
                      stroke="#334155"
                      strokeOpacity="0.35"
                      strokeWidth="0.6"
                      strokeDasharray="1.4 1.4"
                    />
                  </svg>

                  {activeSession.points.map((pt) => {
                    const meta = POINT_COLOR[pt.condition_flag] ?? POINT_COLOR.pending;
                    const isNext = nextPendingPoint?.id === pt.id;
                    return (
                      <button
                        key={pt.id}
                        type="button"
                        onClick={() => openPointEditor(pt, activeSession.sensor_domain)}
                        aria-label={`Titik ${pt.point_label}, status ${meta.label}`}
                        title={`Titik ${pt.point_label}: ${meta.label}`}
                        style={{
                          left: `${pt.rel_x}%`,
                          top: `${pt.rel_y}%`,
                          backgroundColor: meta.fill,
                          borderColor: isNext ? '#0f172a' : '#ffffff',
                        }}
                        className={`tap-scale absolute -translate-x-1/2 -translate-y-1/2 w-10 h-10 md:w-11 md:h-11 rounded-full border-2 text-[11px] md:text-xs font-extrabold text-white shadow-sm flex items-center justify-center cursor-pointer hover:scale-110 transition-transform ${
                          isNext ? 'ring-4 ring-slate-900/25 scale-110' : ''
                        }`}
                      >
                        {pt.point_label}
                      </button>
                    );
                  })}

                  <div className="absolute bottom-2.5 left-3 px-3 py-1.5 rounded-xl bg-white border border-slate-300 text-slate-900 text-[11px] font-bold flex items-center gap-1.5 shadow-xs">
                    <MapPin className="w-3.5 h-3.5 text-[#166534]" />
                    <span>{activeSession.plot?.name ?? activeSession.farm?.name} · Ikuti garis putus-putus</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-700">
                  {Object.entries(POINT_COLOR).map(([k, v]) => (
                    <span
                      key={k}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-50 border border-slate-200"
                    >
                      <span className="w-3 h-3 rounded-full" style={{ backgroundColor: v.fill }} aria-hidden="true" />
                      {v.label}
                    </span>
                  ))}
                </div>
              </section>

              {/* KANAN: KESIMPULAN & SOLUSI (STICKY DI IPAD LANDSCAPE / DESKTOP) */}
              <section className="lg:col-span-5 lg:sticky lg:top-20">
                <div className="native-card rounded-[24px] border-2 border-[#166534] p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-[#166534]">
                      Kesimpulan &amp; Solusi Blok Ini
                    </p>
                    {activeSession.summary_stats?.uniformity_percent !== undefined && (
                      <span className="px-3 py-1 rounded-md text-xs font-extrabold bg-[#e8f0eb] text-[#14532d] num-tabular">
                        Rata Baik: {activeSession.summary_stats.uniformity_percent}%
                      </span>
                    )}
                  </div>

                  <h3 className="text-base sm:text-lg font-extrabold text-slate-900 leading-snug">
                    {activeSession.action_plan?.headline ?? 'Ketuk titik di peta untuk mulai mencatat hasil alat ukur'}
                  </h3>

                  {activeSession.summary_stats?.averages && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {Object.entries(activeSession.summary_stats.averages).map(([metric, avg]) => {
                        const info = FRIENDLY_METRICS[metric] ?? { label: metric, unit: '', hint: '' };
                        const meaning = describeMetricPlain(metric, avg);
                        return (
                          <div key={metric} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                            <p className="text-xs font-bold text-slate-700">{info.label}</p>
                            <div className="flex items-baseline justify-between gap-2 num-tabular">
                              <p className="text-lg font-black text-slate-900">
                                {avg} <span className="text-xs font-semibold text-slate-600">{info.unit}</span>
                              </p>
                              <span className={`px-2 py-0.5 rounded-md text-[11px] font-extrabold border ${meaning.tone}`}>
                                {meaning.word}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="space-y-2">
                    <p className="text-xs font-extrabold text-slate-700">Yang Harus Dilakukan:</p>
                    {(activeSession.action_plan?.steps ?? []).map((step, i) => (
                      <div
                        key={i}
                        className="p-3.5 rounded-xl bg-[#e8f0eb] border border-[#c3d6ca] text-xs sm:text-sm text-slate-900 flex items-start gap-2.5 leading-relaxed"
                      >
                        <CheckCircle2 className="w-4 h-4 text-[#166534] shrink-0 mt-0.5" />
                        <span>{step}</span>
                      </div>
                    ))}
                  </div>

                  {activeSession.action_plan?.hotspot_note && (
                    <div className="p-3.5 rounded-xl bg-[#fef7e6] border-2 border-[#b45309] text-xs sm:text-sm text-slate-900 flex items-start gap-2.5 leading-relaxed">
                      <AlertTriangle className="w-4 h-4 text-[#b45309] shrink-0 mt-0.5" />
                      <span>{activeSession.action_plan.hotspot_note}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (isSpeaking) {
                          stopSpeaking();
                          return;
                        }
                        const headline = activeSession.action_plan?.headline ?? '';
                        const stepsText = (activeSession.action_plan?.steps ?? []).join('. ');
                        const hotspot = activeSession.action_plan?.hotspot_note ?? '';
                        speak(`Hasil cek ${domainFriendlyName} portable. ${headline}. ${stepsText}. ${hotspot}`);
                      }}
                      className="tap-scale touch-target w-full py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {isSpeaking ? <Square className="w-3.5 h-3.5 fill-white" /> : <Volume2 className="w-4 h-4" />}
                      {isSpeaking ? 'Stop Suara' : 'Dengarkan Solusi'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTab('quick');
                        quickMutation.mutate({});
                      }}
                      className="tap-scale touch-target w-full py-3 px-4 rounded-xl bg-[#166534] hover:bg-[#14532d] text-white text-xs sm:text-sm font-extrabold cursor-pointer"
                    >
                      Ke Panduan Pupuk →
                    </button>
                  </div>
                </div>
              </section>
            </div>
          )}
        </div>
      )}

      {/* BottomSheet: Buat Peta Titik Cek Baru */}
      <BottomSheet
        open={newSessionOpen}
        onClose={() => setNewSessionOpen(false)}
        title={`Buat Peta Cek ${domainFriendlyName}`}
        subtitle="Sistem otomatis menyebar titik pengecekan secara merata di blok kebun Anda"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createSessionMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="session-plot" className="block text-xs font-bold text-slate-700 mb-1.5">
              Pilih Blok / Petak Kebun
            </label>
            <select
              id="session-plot"
              value={plotId}
              onChange={(e) => setPlotId(e.target.value)}
              className="w-full min-h-[46px] rounded-xl border-2 border-slate-300 bg-white px-3.5 py-2.5 text-sm font-bold"
            >
              <option value="">Seluruh Kebun</option>
              {activePlots.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <p className="block text-xs font-bold text-slate-700 mb-1.5">Mau cek berapa titik di blok ini?</p>
            <div className="grid grid-cols-2 gap-2.5">
              {[
                { id: 'w_5' as const, label: '5 Titik Cepat', sub: 'Cek harian singkat' },
                { id: 'grid_9' as const, label: '9 Titik Sedang', sub: 'Petak kecil' },
                { id: 'grid_16' as const, label: '16 Titik Detail', sub: 'Blok menengah' },
                { id: 'grid_25' as const, label: '25 Titik Lengkap', sub: 'Paling akurat (1 blok)' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={newPattern === opt.id}
                  onClick={() => setNewPattern(opt.id)}
                  className={`tap-scale min-h-[64px] p-3.5 rounded-xl border-2 text-left cursor-pointer ${
                    newPattern === opt.id
                      ? 'bg-[#e8f0eb] border-[#166534] text-[#14532d]'
                      : 'bg-white border-slate-300 text-slate-800'
                  }`}
                >
                  <p className="text-sm font-extrabold">{opt.label}</p>
                  <p className="text-xs text-slate-600 mt-0.5">{opt.sub}</p>
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={createSessionMutation.isPending}
            className="tap-scale touch-target w-full py-3.5 rounded-xl bg-[#166534] hover:bg-[#14532d] text-white text-sm font-extrabold disabled:opacity-50 cursor-pointer"
          >
            {createSessionMutation.isPending ? 'Sedang Menandai Titik...' : 'Buat & Tampilkan Peta Titik'}
          </button>
        </form>
      </BottomSheet>

      {/* BottomSheet: Input Hasil Ukur 1 Titik */}
      <BottomSheet
        open={Boolean(selectedPoint)}
        onClose={() => setSelectedPoint(null)}
        title={`Catat Hasil Ukur — Titik ${selectedPoint?.point_label ?? ''}`}
        subtitle="Salin angka yang muncul pada layar alat ukur portable Anda"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            recordPointMutation.mutate();
          }}
          className="space-y-4"
        >
          {activeSession && (
            <div className="flex items-center justify-between gap-2 p-3.5 rounded-xl bg-[#e8f0eb] border border-[#c3d6ca]">
              <p className="text-xs sm:text-sm text-[#14532d] font-medium">Isi cepat dengan angka kondisi normal?</p>
              <button
                type="button"
                onClick={() => applyIdealPreset(activeSession.sensor_domain)}
                className="tap-scale touch-target px-3.5 py-2 rounded-xl bg-white border border-[#166534] text-xs font-extrabold text-[#14532d] cursor-pointer shrink-0"
              >
                Isi Angka Bagus
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {Object.entries(pointInputs).map(([metric, val]) => {
              const info = FRIENDLY_METRICS[metric] ?? { label: metric, unit: '', hint: '' };
              return (
                <div key={metric} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <label htmlFor={`metric-${metric}`} className="block text-xs font-extrabold text-slate-800 mb-1.5">
                    {info.label} {info.unit ? `(${info.unit})` : ''}
                  </label>
                  <input
                    id={`metric-${metric}`}
                    type="number"
                    step="0.01"
                    required
                    value={val}
                    onChange={(e) => setPointInputs({ ...pointInputs, [metric]: e.target.value })}
                    className="w-full min-h-[44px] rounded-xl border-2 border-slate-300 focus:border-[#166534] bg-white px-3 py-2 text-base font-extrabold text-slate-900 num-tabular"
                  />
                  {info.hint && <p className="text-xs text-[#166534] font-semibold mt-1">{info.hint}</p>}
                </div>
              );
            })}
          </div>

          <div>
            <label htmlFor="point-notes" className="block text-xs font-bold text-slate-700 mb-1.5">
              Catatan Tambahan di Titik Ini (Opsional)
            </label>
            <input
              id="point-notes"
              type="text"
              value={pointNotes}
              onChange={(e) => setPointNotes(e.target.value)}
              placeholder="Contoh: Tanah agak kering / selang tetes mampet"
              className="w-full min-h-[44px] rounded-xl border-2 border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={recordPointMutation.isPending}
            className="tap-scale touch-target w-full py-3.5 rounded-xl bg-[#166534] hover:bg-[#14532d] text-white text-sm font-extrabold disabled:opacity-50 cursor-pointer"
          >
            {recordPointMutation.isPending ? 'Menyimpan & Menghitung...' : 'Simpan Hasil Titik Ini'}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}
