import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Maximize2,
  Minimize2,
  MousePointer2,
  Pause,
  Play,
  SkipForward,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useAuth } from '@/app/AuthContext';
import { useAccessibility } from '@/app/AccessibilityContext';
import { apiRequest, setStoredToken } from '@/services/apiClient';
import { useToast } from '@/components/native/ToastProvider';
import { NotificationDemoOverlay } from '@/components/showcase/NotificationDemoOverlay';
import { WhatsAppBotShowcaseSlide } from '@/components/showcase/WhatsAppBotShowcaseSlide';
import type { CropCycle, Farm } from '@/types/api';

const IDLE_RESUME_SECONDS = 15;
const STORAGE_KEY = 'agronex_stay_screen_active';

interface SceneStep {
  delayMs: number;
  caption: string;
  buttonText?: string;
  selector?: string;
  performClick?: boolean;
  scrollTop?: number;
  fallbackPos?: { xPct: number; yPct: number };
}

interface ShowcaseScene {
  id: string;
  label: string;
  subtitle: string;
  path: string;
  durationMs: number;
  showNotificationShowcase?: boolean;
  showWhatsAppBotSlide?: boolean;
  steps: SceneStep[];
}

interface StayScreenContextValue {
  enabled: boolean;
  isPlaying: boolean;
  isStarting: boolean;
  idleSecondsLeft: number;
  startStayScreen: () => Promise<void>;
  stopStayScreen: () => void;
  togglePlayPause: () => void;
  nextScene: () => void;
}

const StayScreenContext = createContext<StayScreenContextValue | null>(null);

function findElementForStep(step: SceneStep): HTMLElement | null {
  if (step.buttonText) {
    const target = step.buttonText.trim().toLowerCase();
    const candidates = Array.from(document.querySelectorAll<HTMLElement>('button, a')).filter(
      (el) => el.offsetParent !== null && !el.closest('[data-stay-hud="true"]'),
    );
    const exactMatch = candidates.find((el) => (el.textContent ?? '').trim().toLowerCase() === target);
    if (exactMatch) {
      return exactMatch;
    }
    const partialMatch = candidates.find((el) => (el.textContent ?? '').trim().toLowerCase().includes(target));
    if (partialMatch) {
      return partialMatch;
    }
  }
  if (step.selector) {
    const el = document.querySelector<HTMLElement>(step.selector);
    if (el) {
      return el;
    }
  }
  return null;
}

export function StayScreenProvider({ children }: { children: ReactNode }) {
  const { auth, isAuthenticated, refreshMe } = useAuth();
  const { prefs: a11yPrefs, speak, stopSpeaking } = useAccessibility();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [enabled, setEnabled] = useState<boolean>(() => sessionStorage.getItem(STORAGE_KEY) === '1');
  const [isPlaying, setIsPlaying] = useState<boolean>(() => sessionStorage.getItem(STORAGE_KEY) === '1');
  const [voiceNarration, setVoiceNarration] = useState<boolean>(false);
  const [isStarting, setIsStarting] = useState(false);
  const [sceneIndex, setSceneIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [idleSecondsLeft, setIdleSecondsLeft] = useState(IDLE_RESUME_SECONDS);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [reportPreview, setReportPreview] = useState<string | null>(null);
  const [targetIds, setTargetIds] = useState<{ farmId: string | null; cycleId: string | null }>({
    farmId: null,
    cycleId: null,
  });

  // Virtual cursor & live narration caption state
  const [cursor, setCursor] = useState<{
    visible: boolean;
    x: number;
    y: number;
    clicking: boolean;
    rippleKey: number;
    caption: string;
  }>({
    visible: false,
    x: 240,
    y: 200,
    clicking: false,
    rippleKey: 0,
    caption: '',
  });

  const sceneStartRef = useRef<number>(Date.now());
  const idleDeadlineRef = useRef<number>(Date.now() + IDLE_RESUME_SECONDS * 1000);
  const syntheticGuardUntilRef = useRef<number>(0);

  const loadDemoTargets = useCallback(async () => {
    try {
      const [farmsRes, cyclesRes, notifRes] = await Promise.all([
        apiRequest<{ data: Farm[] }>('/farms'),
        apiRequest<{ data: CropCycle[] }>('/crop-cycles'),
        apiRequest<{ data: { daily_report_preview?: string } }>('/notifications/preferences').catch(() => null),
      ]);
      const farms = farmsRes.data ?? [];
      const mainFarm = farms.find((f) => f.name.toLowerCase().includes('lembang')) ?? farms[0] ?? null;
      const mainCycle = (cyclesRes.data ?? [])[0] ?? null;
      setTargetIds({ farmId: mainFarm?.id ?? null, cycleId: mainCycle?.id ?? null });
      if (notifRes?.data?.daily_report_preview) {
        setReportPreview(notifRes.data.daily_report_preview);
      }
    } catch {
      // Fallback safely
    }
  }, []);

  const scenes: ShowcaseScene[] = useMemo(() => {
    const farmPath = targetIds.farmId ? `/farms/${targetIds.farmId}` : '/farms';
    const cyclePath = targetIds.cycleId ? `/crop-cycles/${targetIds.cycleId}` : '/crop-cycles';
    return [
      {
        id: 'field-decision-quick',
        label: 'FITUR UTAMA 1/4 · Panduan & Keputusan Cepat Kebun',
        subtitle: 'Pilih tanaman & umur tanam → langsung keluar takaran gram pupuk, organik & regeneratif',
        path: '/field-decision',
        durationMs: 15000,
        steps: [
          {
            delayMs: 700,
            caption: 'MENU UTAMA: Cukup pilih tanaman & umur tanam, semua sensor langsung diolah jadi keputusan siap pakai!',
            scrollTop: 0,
            fallbackPos: { xPct: 48, yPct: 32 },
          },
          {
            delayMs: 3200,
            caption: 'Mencoba klik "Tomat" — panduan pupuk & perawatan langsung berubah otomatis dalam 1 ketuk!',
            buttonText: 'Tomat',
            performClick: true,
            fallbackPos: { xPct: 40, yPct: 44 },
          },
          {
            delayMs: 6000,
            caption: 'Memilih "Cabai Merah" umur 1 Minggu (2.400 pohon) untuk melihat takaran spesifik Blok A',
            buttonText: 'Cabai Merah',
            performClick: true,
            fallbackPos: { xPct: 26, yPct: 44 },
          },
          {
            delayMs: 8600,
            caption: 'Menggulir ke Kartu Takaran Pupuk (gram/pohon & total kg 1 blok) + Daftar Kerja Hari Ini yang bisa dicentang',
            scrollTop: 520,
            fallbackPos: { xPct: 50, yPct: 54 },
          },
          {
            delayMs: 11800,
            caption: 'Lengkap dengan Kondisi Tanah/Air/Cuaca berbahasa sederhana, Saran Organik, Regeneratif & tombol Bagikan WA!',
            scrollTop: 1080,
            fallbackPos: { xPct: 52, yPct: 60 },
          },
        ],
      },
      {
        id: 'field-decision-soil',
        label: 'FITUR UTAMA 2/4 · Cek Tanah 25 Titik (Soil Portable)',
        subtitle: 'Peta rekomendasi 5–25 titik ukur (T1–T25), deteksi titik bermasalah & solusi blok',
        path: '/field-decision',
        durationMs: 13000,
        steps: [
          {
            delayMs: 700,
            caption: 'Mengklik tab "Cek Tanah (Soil Portable)" untuk melihat peta 25 titik sampel T1–T25 di Blok A',
            buttonText: 'Soil Portable',
            performClick: true,
            scrollTop: 0,
            fallbackPos: { xPct: 40, yPct: 28 },
          },
          {
            delayMs: 3600,
            caption: 'Jalur zig-zag memandu petani berjalan di blok — titik merah (T4, T12, T19) otomatis ditandai bermasalah!',
            scrollTop: 280,
            fallbackPos: { xPct: 42, yPct: 54 },
          },
          {
            delayMs: 6800,
            caption: 'Mengklik titik T4 pada peta untuk membuka formulir catat angka alat ukur portable',
            buttonText: 'T4',
            performClick: true,
            fallbackPos: { xPct: 52, yPct: 52 },
          },
          {
            delayMs: 10200,
            caption: 'Menutup jendela titik T4 — tiap kolom dilengkapi panduan angka ideal agar mudah dipahami siapa saja',
            selector: '[aria-label="Tutup jendela"]',
            performClick: true,
            fallbackPos: { xPct: 72, yPct: 24 },
          },
        ],
      },
      {
        id: 'field-decision-water-env',
        label: 'FITUR UTAMA 3/4 · Cek Air & Cek Cuaca Portable',
        subtitle: 'Pemetaan kualitas air siram, larutan nutrisi, suhu, kelembapan udara & cahaya',
        path: '/field-decision',
        durationMs: 11500,
        steps: [
          {
            delayMs: 700,
            caption: 'Mengklik tab "Cek Air (Water Portable)" untuk memeriksa kualitas air baku & larutan nutrisi per titik',
            buttonText: 'Water Portable',
            performClick: true,
            scrollTop: 0,
            fallbackPos: { xPct: 60, yPct: 28 },
          },
          {
            delayMs: 4600,
            caption: 'Mengklik tab "Cek Cuaca (Lingkungan Portable)" untuk memantau suhu, kelembapan udara & cahaya blok',
            buttonText: 'Lingkungan Portable',
            performClick: true,
            scrollTop: 0,
            fallbackPos: { xPct: 80, yPct: 28 },
          },
          {
            delayMs: 8400,
            caption: 'Semua hasil Cek Tanah, Air & Cuaca otomatis digabungkan ke Keputusan Hari Ini & Analisa Lengkap ACRE!',
            scrollTop: 260,
            fallbackPos: { xPct: 68, yPct: 62 },
          },
        ],
      },
      {
        id: 'whatsapp-bot-showcase',
        label: 'FITUR UTAMA 4/4 · Chatbot AI WhatsApp 24 Jam',
        subtitle: 'Cukup ketik /bot agronex di WhatsApp → cek SENSOR, LAPORAN, BIAYA & tanya Asisten AI TERRA',
        path: '/settings',
        durationMs: 14500,
        showWhatsAppBotSlide: true,
        steps: [
          {
            delayMs: 700,
            caption: 'FITUR UNGGULAN: Ketik "/bot agronex" di WhatsApp untuk mengaktifkan sesi Chatbot AI 30 menit!',
            fallbackPos: { xPct: 28, yPct: 38 },
          },
          {
            delayMs: 3900,
            caption: 'Ketik "SENSOR" — data real-time SoilSense, Sensor Air 00101 & EnviroSense langsung dikirim ke WA!',
            fallbackPos: { xPct: 48, yPct: 38 },
          },
          {
            delayMs: 8200,
            caption: 'Langsung tanya masalah tanaman & irigasi — Asisten AI TERRA menjawab berbasis data kebun + ingat konteks!',
            fallbackPos: { xPct: 72, yPct: 58 },
          },
          {
            delayMs: 12000,
            caption: 'Ketik "/stop" kapan saja untuk mematikan sesi bot — chat pribadi & grup WhatsApp tetap aman!',
            fallbackPos: { xPct: 48, yPct: 68 },
          },
        ],
      },
      {
        id: 'dashboard',
        label: 'Beranda Kebun & Ringkasan Harian',
        subtitle: 'Pintasan Menu Utama, KPI kebun, catatan tanam aktif & aktivitas terbaru',
        path: '/',
        durationMs: 8500,
        steps: [
          {
            delayMs: 700,
            caption: 'Membuka Beranda Kebun: ringkasan cepat lahan aktif, pintasan Menu Utama & status harian',
            scrollTop: 0,
            fallbackPos: { xPct: 45, yPct: 32 },
          },
          {
            delayMs: 3800,
            caption: 'Menggulir ke daftar Catatan Tanam Aktif & Aktivitas Lapangan terbaru tim kebun',
            scrollTop: 360,
            fallbackPos: { xPct: 55, yPct: 60 },
          },
          {
            delayMs: 6600,
            caption: 'Lanjut ke Peta Polygon Lahan untuk melihat batas & luas tiap blok',
            scrollTop: 0,
            fallbackPos: { xPct: 32, yPct: 26 },
          },
        ],
      },
      {
        id: 'farm-map',
        label: 'Peta Interaktif & Polygon Lahan',
        subtitle: 'Pemetaan batas lahan & blok berwarna dengan kalkulasi luas otomatis',
        path: farmPath,
        durationMs: 10000,
        steps: [
          {
            delayMs: 700,
            caption: 'Membuka tab Peta & Plot pada Kebun Agro Lembang Utama',
            buttonText: 'Peta & Plot',
            performClick: true,
            fallbackPos: { xPct: 30, yPct: 30 },
          },
          {
            delayMs: 2600,
            caption: 'Mengklik tombol Grid agar batas polygon lahan terlihat tajam & kontras',
            buttonText: 'Grid',
            performClick: true,
            fallbackPos: { xPct: 34, yPct: 47 },
          },
          {
            delayMs: 5200,
            caption: 'Mengklik Blok A · Cabai Merah Keriting untuk memusatkan peta & cek biaya blok',
            buttonText: 'Blok A',
            performClick: true,
            fallbackPos: { xPct: 52, yPct: 68 },
          },
          {
            delayMs: 7800,
            caption: 'Luas 6.210 m², biaya blok & hasil panen langsung tampil di kartu peta',
            fallbackPos: { xPct: 72, yPct: 64 },
          },
        ],
      },
      {
        id: 'farm-finance',
        label: 'Keuangan & Analisa Biaya Lahan',
        subtitle: 'Belanja pupuk, upah buruh, hasil panen, ROI % & biaya per blok',
        path: farmPath,
        durationMs: 10000,
        steps: [
          {
            delayMs: 700,
            caption: 'Mengklik tab Keuangan & Analisa untuk membuka buku kas kebun',
            buttonText: 'Keuangan & Analisa',
            performClick: true,
            fallbackPos: { xPct: 42, yPct: 30 },
          },
          {
            delayMs: 3200,
            caption: 'Meninjau 4 KPI: Total Biaya, Pemasukan Panen, Laba Bersih & ROI 89,8%',
            fallbackPos: { xPct: 52, yPct: 42 },
          },
          {
            delayMs: 5800,
            caption: 'Menggulir ke Struktur Biaya (Pupuk vs Buruh), Tren Bulanan & Analisa per Blok',
            scrollTop: 420,
            fallbackPos: { xPct: 46, yPct: 58 },
          },
          {
            delayMs: 8200,
            caption: 'Mengklik preset cepat "+ Belanja Pupuk" untuk contoh pencatatan 1 ketuk',
            buttonText: '+ Belanja Pupuk',
            performClick: true,
            fallbackPos: { xPct: 78, yPct: 50 },
          },
        ],
      },
      {
        id: 'iot-monitoring',
        label: 'Monitoring Sensor & Perangkat IoT',
        subtitle: 'Pembacaan sensor tanah, air & cuaca mikro real-time beserta grafik tren',
        path: '/monitoring',
        durationMs: 9000,
        steps: [
          {
            delayMs: 700,
            caption: 'Membuka Monitoring Sensor: memeriksa 4 perangkat IoT berstatus Online',
            fallbackPos: { xPct: 45, yPct: 30 },
          },
          {
            delayMs: 3600,
            caption: 'Menggulir ke grafik tren (sparkline) Kelembapan Tanah, pH, EC & Suhu',
            scrollTop: 320,
            fallbackPos: { xPct: 55, yPct: 54 },
          },
          {
            delayMs: 6500,
            caption: 'Memeriksa indikator baterai & kekuatan sinyal perangkat lapangan',
            scrollTop: 580,
            fallbackPos: { xPct: 48, yPct: 62 },
          },
        ],
      },
      {
        id: 'automation',
        label: 'Otomasi Irigasi & Pencampuran Pupuk',
        subtitle: 'Jadwal otomatis, ambang kelembapan, resep AB-Mix & STOP Darurat',
        path: '/automation',
        durationMs: 9000,
        steps: [
          {
            delayMs: 700,
            caption: 'Membuka Otomasi Irigasi Tetes Blok A & Mixer Fertigasi AB-Mix Greenhouse B',
            fallbackPos: { xPct: 45, yPct: 32 },
          },
          {
            delayMs: 3800,
            caption: 'Menampilkan aturan ambang sensor (< 42%) & resep EC 2.0 / pH 6.0 dengan fail-safe',
            scrollTop: 340,
            fallbackPos: { xPct: 52, yPct: 56 },
          },
          {
            delayMs: 6800,
            caption: 'Tersedia tombol kontrol manual Siram / Fertigasi & STOP Darurat',
            scrollTop: 120,
            fallbackPos: { xPct: 70, yPct: 44 },
          },
        ],
      },
      {
        id: 'acre',
        label: 'Rekomendasi Keputusan (ACRE)',
        subtitle: 'Analisis terstruktur Mode Presisi & Regeneratif berbasis data kebun',
        path: '/recommendations',
        durationMs: 9500,
        steps: [
          {
            delayMs: 700,
            caption: 'Membuka Rekomendasi ACRE: memilih pendekatan Mode Regeneratif / Presisi',
            buttonText: 'Mode Regeneratif',
            performClick: true,
            fallbackPos: { xPct: 76, yPct: 38 },
          },
          {
            delayMs: 3600,
            caption: 'Menggulir ke kartu Rekomendasi Keputusan lengkap dengan tindakan & bukti sensor',
            scrollTop: 420,
            fallbackPos: { xPct: 48, yPct: 54 },
          },
          {
            delayMs: 6800,
            caption: 'Menampilkan bukti SOP tervalidasi, catatan keselamatan & umpan balik petani',
            scrollTop: 720,
            fallbackPos: { xPct: 52, yPct: 64 },
          },
        ],
      },
      {
        id: 'ai-camera',
        label: 'Asisten AI & Kamera Diagnosa',
        subtitle: 'Chatbot agronomi kontekstual & diagnosa visual gejala tanaman',
        path: '/ai-assistant',
        durationMs: 9500,
        steps: [
          {
            delayMs: 700,
            caption: 'Membuka Asisten AI TERRA: tanya jawab agronomi berbasis konteks lahan & sensor',
            fallbackPos: { xPct: 54, yPct: 42 },
          },
          {
            delayMs: 3500,
            caption: 'Mengklik tab Kamera Diagnosa untuk memotret daun, hama, atau kondisi tanah',
            buttonText: 'Kamera Diagnosa',
            performClick: true,
            fallbackPos: { xPct: 52, yPct: 26 },
          },
          {
            delayMs: 6800,
            caption: 'Mengklik tab Pengetahuan untuk melihat Basis Pengetahuan Ilmiah & Lokal',
            buttonText: 'Pengetahuan',
            performClick: true,
            fallbackPos: { xPct: 75, yPct: 26 },
          },
        ],
      },
      {
        id: 'mentoring',
        label: 'Pendampingan & Konsultasi Tim Ahli',
        subtitle: 'Pengajuan kunjungan lapangan & konsultasi online terjadwal otomatis',
        path: '/mentoring',
        durationMs: 9000,
        steps: [
          {
            delayMs: 700,
            caption: 'Menampilkan jadwal otomatis Kunjungan Lapangan & Konsultasi Online terkonfirmasi',
            fallbackPos: { xPct: 46, yPct: 44 },
          },
          {
            delayMs: 4200,
            caption: 'Mengklik tab Direktori Tim Ahli untuk melihat profil Agronomis & Engineer IoT',
            buttonText: 'Direktori Tim Ahli',
            performClick: true,
            fallbackPos: { xPct: 46, yPct: 30 },
          },
          {
            delayMs: 7000,
            caption: 'Pengguna bisa langsung memilih Kunjungan Lahan atau Konsultasi Online per ahli',
            scrollTop: 220,
            fallbackPos: { xPct: 52, yPct: 58 },
          },
        ],
      },
      {
        id: 'academy',
        label: 'Edukasi, Seminar & Materi Pertanian',
        subtitle: 'Pendaftaran seminar/pelatihan 1-ketuk & perpustakaan modul budidaya',
        path: '/academy',
        durationMs: 9000,
        steps: [
          {
            delayMs: 700,
            caption: 'Menampilkan jadwal Seminar Nasional, Pelatihan Fertigasi & Sekolah Lapang',
            fallbackPos: { xPct: 44, yPct: 45 },
          },
          {
            delayMs: 4200,
            caption: 'Mengklik tab Materi & Informasi untuk membuka perpustakaan modul & SOP',
            buttonText: 'Materi & Informasi',
            performClick: true,
            fallbackPos: { xPct: 46, yPct: 30 },
          },
          {
            delayMs: 7000,
            caption: 'Petani dapat mencari & membaca panduan kalibrasi sensor, PHT & analisa biaya',
            scrollTop: 220,
            fallbackPos: { xPct: 52, yPct: 56 },
          },
        ],
      },
      {
        id: 'crop-cycle',
        label: 'Siklus Tanam & Observasi HST',
        subtitle: 'Pelacakan umur tanaman otomatis, fase tumbuh & catatan lapangan',
        path: cyclePath,
        durationMs: 8500,
        steps: [
          {
            delayMs: 700,
            caption: 'Membuka detail Siklus Tanam Cabai (34 HST): cek umur & fase tumbuh aktual',
            fallbackPos: { xPct: 46, yPct: 34 },
          },
          {
            delayMs: 4200,
            caption: 'Menggulir ke riwayat observasi gejala daun & dokumentasi foto lapangan',
            scrollTop: 340,
            fallbackPos: { xPct: 50, yPct: 58 },
          },
        ],
      },
      {
        id: 'notif-showcase',
        label: 'Notifikasi WhatsApp, Chatbot WA & Email Harian',
        subtitle: 'Laporan harian otomatis ke WhatsApp & Email + tanya Asisten AI langsung di WA',
        path: '/settings',
        durationMs: 11000,
        showNotificationShowcase: true,
        steps: [
          {
            delayMs: 700,
            caption: 'Notifikasi Laporan Harian Kebun masuk otomatis ke WhatsApp & Kotak Masuk Email!',
            fallbackPos: { xPct: 30, yPct: 30 },
          },
          {
            delayMs: 3800,
            caption: 'Di WhatsApp cukup ketik "/bot agronex" untuk mengaktifkan Chatbot AI, lalu tanya kondisi kebun!',
            fallbackPos: { xPct: 34, yPct: 56 },
          },
          {
            delayMs: 6600,
            caption: 'Chatbot AI TERRA langsung membalas di WhatsApp berdasarkan data Sensor SoilSense!',
            fallbackPos: { xPct: 30, yPct: 68 },
          },
          {
            delayMs: 8800,
            caption: 'Ringkasan KPI & jadwal irigasi pagi juga terkirim rapi ke Email setiap pukul 07:00 WIB',
            fallbackPos: { xPct: 70, yPct: 50 },
          },
        ],
      },
    ];
  }, [targetIds.cycleId, targetIds.farmId]);

  const startStayScreen = useCallback(async () => {
    if (isStarting) {
      return;
    }
    setIsStarting(true);
    try {
      if (!isAuthenticated) {
        const res = await apiRequest<{ message: string; data: { token: string } }>('/auth/showcase-bypass', {
          method: 'POST',
        });
        setStoredToken(res.data.token);
        await refreshMe();
      }
      await loadDemoTargets();
      sessionStorage.setItem(STORAGE_KEY, '1');
      setSceneIndex(0);
      setProgress(0);
      setEnabled(true);
      setIsPlaying(true);
      showToast('Mode Stay Screen Publik aktif. Sentuh layar kapan saja untuk mencoba langsung.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengaktifkan Mode Stay Screen.';
      showToast(msg, 'error');
    } finally {
      setIsStarting(false);
    }
  }, [isAuthenticated, isStarting, loadDemoTargets, refreshMe, showToast]);

  const stopStayScreen = useCallback(() => {
    sessionStorage.removeItem(STORAGE_KEY);
    setEnabled(false);
    setIsPlaying(false);
    setProgress(0);
    setCursor((prev) => ({ ...prev, visible: false, clicking: false }));
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    }
    showToast('Mode Stay Screen dinonaktifkan.', 'info');
  }, [showToast]);

  const togglePlayPause = useCallback(() => {
    setIsPlaying((prev) => {
      const next = !prev;
      if (!next) {
        idleDeadlineRef.current = Date.now() + IDLE_RESUME_SECONDS * 1000;
        setIdleSecondsLeft(IDLE_RESUME_SECONDS);
        setCursor((c) => ({ ...c, visible: false, clicking: false }));
      } else {
        sceneStartRef.current = Date.now();
        setProgress(0);
      }
      return next;
    });
  }, []);

  const nextScene = useCallback(() => {
    setSceneIndex((prev) => (prev + 1) % scenes.length);
    sceneStartRef.current = Date.now();
    setProgress(0);
  }, [scenes.length]);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      void document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (enabled && isAuthenticated && !targetIds.farmId) {
      void loadDemoTargets();
    }
  }, [enabled, isAuthenticated, loadDemoTargets, targetIds.farmId]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('stay') === '1' && !enabled && !isStarting) {
      void startStayScreen();
    }
  }, [enabled, isStarting, startStayScreen]);

  // Execute active scene + choreographed virtual cursor glides, click ripples & narration captions
  useEffect(() => {
    if (!enabled || !isPlaying || !isAuthenticated) {
      setCursor((c) => (c.visible ? { ...c, visible: false, clicking: false } : c));
      return;
    }

    const scene = scenes[sceneIndex % scenes.length];
    sceneStartRef.current = Date.now();
    setProgress(0);

    navigate(scene.path);
    window.scrollTo({ top: 0, behavior: 'auto' });

    setCursor((prev) => ({
      ...prev,
      visible: true,
      clicking: false,
      caption: `Menampilkan ${scene.label}...`,
    }));

    const timers: number[] = [];

    for (const step of scene.steps) {
      const moveTimer = window.setTimeout(() => {
        const el = findElementForStep(step);
        let targetX = Math.round(window.innerWidth * ((step.fallbackPos?.xPct ?? 50) / 100));
        let targetY = Math.round(window.innerHeight * ((step.fallbackPos?.yPct ?? 45) / 100));

        if (el) {
          const rect = el.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            targetX = Math.round(rect.left + Math.min(rect.width * 0.5, 90));
            targetY = Math.round(rect.top + rect.height * 0.5);
          }
        }

        // Clamp inside visible screen comfortably
        targetX = Math.max(36, Math.min(window.innerWidth - 60, targetX));
        targetY = Math.max(48, Math.min(window.innerHeight - 130, targetY));

        setCursor((prev) => ({
          ...prev,
          visible: true,
          x: targetX,
          y: targetY,
          clicking: false,
          caption: step.caption,
        }));

        // After cursor glides to target (650ms), animate click ripple & perform real non-destructive click/scroll!
        const actionTimer = window.setTimeout(() => {
          if (step.performClick || step.scrollTop !== undefined) {
            setCursor((prev) => ({
              ...prev,
              clicking: true,
              rippleKey: prev.rippleKey + 1,
            }));

            syntheticGuardUntilRef.current = Date.now() + 260;

            if (step.performClick) {
              const liveEl = findElementForStep(step);
              if (liveEl) {
                liveEl.click();
              }
            }

            if (step.scrollTop !== undefined) {
              const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
              window.scrollTo({ top: Math.min(maxScroll, step.scrollTop), behavior: 'smooth' });
            }

            const releaseTimer = window.setTimeout(() => {
              setCursor((prev) => ({ ...prev, clicking: false }));
            }, 340);
            timers.push(releaseTimer);
          }
        }, 650);

        timers.push(actionTimer);
      }, step.delayMs);

      timers.push(moveTimer);
    }

    const progressTimer = window.setInterval(() => {
      const elapsed = Date.now() - sceneStartRef.current;
      const pct = Math.min(100, (elapsed / scene.durationMs) * 100);
      setProgress(pct);
      if (elapsed >= scene.durationMs) {
        setSceneIndex((prev) => (prev + 1) % scenes.length);
      }
    }, 120);

    return () => {
      for (const id of timers) {
        window.clearTimeout(id);
      }
      window.clearInterval(progressTimer);
    };
  }, [enabled, isPlaying, isAuthenticated, navigate, sceneIndex, scenes]);

  // Bacakan narasi Auto Tutor dalam Bahasa Indonesia saat Suara Narasi aktif
  useEffect(() => {
    if (!enabled || !isPlaying) {
      stopSpeaking();
      return;
    }
    if ((voiceNarration || a11yPrefs.autoSpeak) && cursor.caption) {
      speak(cursor.caption);
    }
  }, [a11yPrefs.autoSpeak, cursor.caption, enabled, isPlaying, speak, stopSpeaking, voiceNarration]);

  // Real human interaction pauses immediately (ignoring synthetic cursor clicks & HUD clicks)
  useEffect(() => {
    if (!enabled) {
      return;
    }

    const handleUserActivity = (ev: Event) => {
      if (Date.now() < syntheticGuardUntilRef.current) {
        return;
      }
      if ('isTrusted' in ev && !ev.isTrusted) {
        return;
      }
      const target = ev.target as HTMLElement | null;
      if (target && target.closest('[data-stay-hud="true"]')) {
        return;
      }

      idleDeadlineRef.current = Date.now() + IDLE_RESUME_SECONDS * 1000;
      setIdleSecondsLeft(IDLE_RESUME_SECONDS);
      setIsPlaying((currentlyPlaying) => (currentlyPlaying ? false : currentlyPlaying));
    };

    const events: Array<keyof WindowEventMap> = ['pointerdown', 'touchstart', 'wheel', 'keydown'];
    for (const evt of events) {
      window.addEventListener(evt, handleUserActivity, { passive: true, capture: true });
    }

    return () => {
      for (const evt of events) {
        window.removeEventListener(evt, handleUserActivity, { capture: true });
      }
    };
  }, [enabled]);

  // 15-second idle auto-resume countdown
  useEffect(() => {
    if (!enabled || isPlaying) {
      return;
    }

    const ticker = window.setInterval(() => {
      const remainingMs = idleDeadlineRef.current - Date.now();
      const secs = Math.max(0, Math.ceil(remainingMs / 1000));
      setIdleSecondsLeft(secs);
      if (remainingMs <= 0) {
        setIsPlaying(true);
        setSceneIndex((prev) => (prev + 1) % scenes.length);
      }
    }, 250);

    return () => window.clearInterval(ticker);
  }, [enabled, isPlaying, scenes.length]);

  const currentScene = scenes[sceneIndex % scenes.length];
  const captionAlignRight = cursor.x > window.innerWidth * 0.62;

  return (
    <StayScreenContext.Provider
      value={{
        enabled,
        isPlaying,
        isStarting,
        idleSecondsLeft,
        startStayScreen,
        stopStayScreen,
        togglePlayPause,
        nextScene,
      }}
    >
      {children}

      {/* Slide Khusus Chatbot AI WhatsApp 24 Jam pada Auto Demo Stay Screen */}
      <WhatsAppBotShowcaseSlide
        open={Boolean(enabled && isPlaying && isAuthenticated && currentScene.showWhatsAppBotSlide)}
        isStayScreenScene
        onClose={togglePlayPause}
      />

      {/* Animasi Simulasi Notifikasi WhatsApp + Chatbot WA + Email Laporan Harian saat Scene Stay Screen */}
      <NotificationDemoOverlay
        open={Boolean(enabled && isPlaying && isAuthenticated && currentScene.showNotificationShowcase)}
        isStayScreenScene
        reportPreview={reportPreview}
        recipientEmail={auth?.user.email ?? 'dummy1@agronex.id'}
        recipientName={auth?.user.name ?? 'dummy1'}
        onClose={togglePlayPause}
      />

      {/* Virtual Animated Demo Cursor + Click Ripple + Live Action Caption */}
      {enabled && isPlaying && isAuthenticated && cursor.visible && (
        <div
          aria-hidden="true"
          className="fixed z-[60] pointer-events-none transition-[left,top] duration-700 ease-out"
          style={{ left: `${cursor.x}px`, top: `${cursor.y}px` }}
        >
          {/* Click Ripple Ring */}
          {cursor.rippleKey > 0 && (
            <span
              key={cursor.rippleKey}
              className="absolute -left-5 -top-5 w-11 h-11 rounded-full border-2 border-[#166534] bg-[#166534]/20 animate-ping"
              style={{ animationIterationCount: 1, animationDuration: '650ms' }}
            />
          )}

          {/* Pointer Icon */}
          <div
            className={`relative transition-transform duration-150 ${
              cursor.clicking ? 'scale-85 translate-y-0.5' : 'scale-100'
            }`}
          >
            <MousePointer2
              className="w-7 h-7 text-slate-950 fill-white drop-shadow-[0_4px_10px_rgba(0,0,0,0.45)]"
              strokeWidth={2.2}
            />
          </div>

          {/* Live Action Explanation Bubble Right Next to Cursor */}
          {cursor.caption && (
            <div
              className={`mt-1.5 max-w-[260px] sm:max-w-[320px] rounded-2xl bg-slate-900 text-white border border-slate-700 shadow-xl px-3.5 py-2.5 ${
                captionAlignRight ? '-translate-x-[88%]' : 'translate-x-2'
              }`}
            >
              <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-green-200">
                <span className="w-2 h-2 rounded-full bg-[#166534] border border-white" />
                <span>{cursor.clicking ? 'Mengklik / Berinteraksi' : 'Auto Tutor Aktif'}</span>
              </div>
              <p className="text-xs font-medium leading-snug text-white mt-0.5">{cursor.caption}</p>
            </div>
          )}
        </div>
      )}

      {/* Floating Stay Screen HUD (HP, iPad & Desktop — Solid Colors) */}
      {enabled && isAuthenticated && (
        <div
          data-stay-hud="true"
          className={`fixed z-50 transition-all ${
            isPlaying
              ? 'bottom-20 md:bottom-5 left-1/2 -translate-x-1/2 w-[calc(100%-24px)] max-w-xl'
              : 'bottom-20 md:bottom-5 right-4 max-w-sm'
          }`}
        >
          {isPlaying ? (
            <div className="rounded-2xl bg-slate-900 text-white border border-slate-700 shadow-2xl overflow-hidden">
              <div className="h-1.5 bg-slate-800 w-full">
                <div
                  className="h-full bg-[#166534] transition-all duration-150"
                  style={{ width: `${progress}%` }}
                />
              </div>

              <div className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#166534] border border-white shrink-0" />
                    <p className="text-xs font-extrabold text-white truncate">
                      Auto Tutor ({sceneIndex + 1}/{scenes.length}) · {currentScene.label}
                    </p>
                  </div>
                  <p className="text-[11px] text-slate-300 truncate mt-0.5">
                    {cursor.caption || currentScene.subtitle} ·{' '}
                    <span className="text-white font-semibold">Sentuh layar untuk coba langsung</span>
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    title={voiceNarration || a11yPrefs.autoSpeak ? 'Matikan Suara Narasi' : 'Aktifkan Suara Narasi'}
                    onClick={() => {
                      const next = !(voiceNarration || a11yPrefs.autoSpeak);
                      setVoiceNarration(next);
                      if (next && cursor.caption) {
                        speak(cursor.caption);
                      } else if (!next) {
                        stopSpeaking();
                      }
                    }}
                    className={`p-2 rounded-xl text-white cursor-pointer ${
                      voiceNarration || a11yPrefs.autoSpeak
                        ? 'bg-[#166534] hover:bg-[#14532d]'
                        : 'bg-slate-800 hover:bg-slate-700'
                    }`}
                  >
                    {voiceNarration || a11yPrefs.autoSpeak ? (
                      <Volume2 className="w-3.5 h-3.5" />
                    ) : (
                      <VolumeX className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    title="Jeda"
                    onClick={togglePlayPause}
                    className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white cursor-pointer"
                  >
                    <Pause className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Materi Berikutnya"
                    onClick={nextScene}
                    className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white cursor-pointer"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title={isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'}
                    onClick={toggleFullscreen}
                    className="hidden sm:inline-flex p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white cursor-pointer"
                  >
                    {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    title="Matikan Auto Tutor"
                    onClick={stopStayScreen}
                    className="p-2 rounded-xl bg-[#b91c1c] hover:bg-[#991b1b] text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-slate-900 text-white border border-slate-700 shadow-xl px-3.5 py-2.5 flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-[#166534] text-white flex items-center justify-center shrink-0">
                <Video className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-white leading-tight">Mode Interaktif Aktif</p>
                <p className="text-[11px] text-slate-300">
                  Auto Tutor lanjut dalam <strong className="text-white">{idleSecondsLeft} dtk</strong>
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  title="Lanjutkan Auto Tutor Sekarang"
                  onClick={togglePlayPause}
                  className="p-1.5 rounded-lg bg-[#166534] hover:bg-[#14532d] text-white cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="Matikan Auto Tutor"
                  onClick={stopStayScreen}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-[#b91c1c] text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </StayScreenContext.Provider>
  );
}

export function useStayScreen(): StayScreenContextValue {
  const ctx = useContext(StayScreenContext);
  if (!ctx) {
    throw new Error('useStayScreen must be used within StayScreenProvider');
  }
  return ctx;
}
