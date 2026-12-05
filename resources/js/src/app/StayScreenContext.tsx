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
import { Maximize2, Minimize2, Pause, Play, SkipForward, Video, X } from 'lucide-react';
import { useAuth } from '@/app/AuthContext';
import { apiRequest, setStoredToken } from '@/services/apiClient';
import { useToast } from '@/components/native/ToastProvider';
import type { CropCycle, Farm } from '@/types/api';

const IDLE_RESUME_SECONDS = 15;
const STORAGE_KEY = 'agronex_stay_screen_active';

interface ShowcaseScene {
  id: string;
  label: string;
  subtitle: string;
  path: string;
  durationMs: number;
  clickTabText?: string;
  scrollDown?: boolean;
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

export function StayScreenProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, refreshMe } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [enabled, setEnabled] = useState<boolean>(() => sessionStorage.getItem(STORAGE_KEY) === '1');
  const [isPlaying, setIsPlaying] = useState<boolean>(() => sessionStorage.getItem(STORAGE_KEY) === '1');
  const [isStarting, setIsStarting] = useState(false);
  const [sceneIndex, setSceneIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [idleSecondsLeft, setIdleSecondsLeft] = useState(IDLE_RESUME_SECONDS);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [targetIds, setTargetIds] = useState<{ farmId: string | null; cycleId: string | null }>({
    farmId: null,
    cycleId: null,
  });

  const sceneStartRef = useRef<number>(Date.now());
  const idleDeadlineRef = useRef<number>(Date.now() + IDLE_RESUME_SECONDS * 1000);

  const loadDemoTargets = useCallback(async () => {
    try {
      const [farmsRes, cyclesRes] = await Promise.all([
        apiRequest<{ data: Farm[] }>('/farms'),
        apiRequest<{ data: CropCycle[] }>('/crop-cycles'),
      ]);
      const farms = farmsRes.data ?? [];
      const mainFarm = farms.find((f) => f.name.toLowerCase().includes('lembang')) ?? farms[0] ?? null;
      const mainCycle = (cyclesRes.data ?? [])[0] ?? null;
      setTargetIds({ farmId: mainFarm?.id ?? null, cycleId: mainCycle?.id ?? null });
    } catch {
      // Fallback to general list pages if fetching IDs fails
    }
  }, []);

  const scenes: ShowcaseScene[] = useMemo(() => {
    const farmPath = targetIds.farmId ? `/farms/${targetIds.farmId}` : '/farms';
    const cyclePath = targetIds.cycleId ? `/crop-cycles/${targetIds.cycleId}` : '/crop-cycles';
    return [
      {
        id: 'dashboard',
        label: 'Dasbor Operasional TERRA',
        subtitle: 'Ringkasan harian kebun, KPI, progres HST & aktivitas terbaru',
        path: '/',
        durationMs: 8000,
        scrollDown: true,
      },
      {
        id: 'farm-map',
        label: 'Peta Interaktif & Polygon Lahan',
        subtitle: 'Pemetaan batas lahan & blok berwarna dengan kalkulasi luas otomatis',
        path: farmPath,
        durationMs: 9000,
        clickTabText: 'Peta & Plot',
        scrollDown: false,
      },
      {
        id: 'farm-finance',
        label: 'Keuangan & Analisa Biaya Lahan',
        subtitle: 'Belanja pupuk, upah buruh, hasil panen, ROI % & biaya per blok',
        path: farmPath,
        durationMs: 9500,
        clickTabText: 'Keuangan & Analisa',
        scrollDown: true,
      },
      {
        id: 'iot-monitoring',
        label: 'Monitoring Sensor & Perangkat IoT',
        subtitle: 'Pembacaan sensor tanah, air & cuaca mikro real-time beserta grafik tren',
        path: '/monitoring',
        durationMs: 8500,
        scrollDown: true,
      },
      {
        id: 'automation',
        label: 'Otomasi Irigasi & Pencampuran Pupuk',
        subtitle: 'Jadwal otomatis, ambang kelembapan, resep AB-Mix & STOP Darurat',
        path: '/automation',
        durationMs: 8500,
        scrollDown: true,
      },
      {
        id: 'acre',
        label: 'Rekomendasi Keputusan (ACRE)',
        subtitle: 'Analisis terstruktur Mode Presisi & Regeneratif berbasis data kebun',
        path: '/recommendations',
        durationMs: 9000,
        scrollDown: true,
      },
      {
        id: 'ai-camera',
        label: 'Asisten AI & Kamera Diagnosa',
        subtitle: 'Chatbot agronomi kontekstual & diagnosa visual gejala tanaman',
        path: '/ai-assistant',
        durationMs: 9000,
        clickTabText: 'Kamera Diagnosa',
        scrollDown: false,
      },
      {
        id: 'mentoring',
        label: 'Pendampingan & Konsultasi Tim Ahli',
        subtitle: 'Pengajuan kunjungan lapangan & konsultasi online terjadwal otomatis',
        path: '/mentoring',
        durationMs: 8500,
        scrollDown: true,
      },
      {
        id: 'academy',
        label: 'Edukasi, Seminar & Materi Pertanian',
        subtitle: 'Pendaftaran seminar/pelatihan 1-ketuk & perpustakaan modul budidaya',
        path: '/academy',
        durationMs: 8500,
        scrollDown: true,
      },
      {
        id: 'crop-cycle',
        label: 'Siklus Tanam & Observasi HST',
        subtitle: 'Pelacakan umur tanaman otomatis, fase tumbuh & catatan lapangan',
        path: cyclePath,
        durationMs: 8000,
        scrollDown: true,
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

  // Load farm/cycle IDs automatically if resumed from sessionStorage
  useEffect(() => {
    if (enabled && isAuthenticated && !targetIds.farmId) {
      void loadDemoTargets();
    }
  }, [enabled, isAuthenticated, loadDemoTargets, targetIds.farmId]);

  // Support direct kiosk URL ?stay=1
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('stay') === '1' && !enabled && !isStarting) {
      void startStayScreen();
    }
  }, [enabled, isStarting, startStayScreen]);

  // Execute active scene navigation + tab switching + gentle auto-scroll when playing
  useEffect(() => {
    if (!enabled || !isPlaying || !isAuthenticated) {
      return;
    }

    const scene = scenes[sceneIndex % scenes.length];
    sceneStartRef.current = Date.now();
    setProgress(0);

    navigate(scene.path);
    window.scrollTo({ top: 0, behavior: 'auto' });

    const tabTimer = window.setTimeout(() => {
      if (scene.clickTabText) {
        const btns = Array.from(document.querySelectorAll('button'));
        const targetBtn = btns.find((b) => (b.textContent ?? '').includes(scene.clickTabText!));
        if (targetBtn) {
          targetBtn.click();
        }
      }
    }, 650);

    const scrollDownTimer = window.setTimeout(() => {
      if (scene.scrollDown) {
        const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        if (maxScroll > 120) {
          window.scrollTo({ top: Math.min(maxScroll, 460), behavior: 'smooth' });
        }
      }
    }, Math.round(scene.durationMs * 0.42));

    const scrollUpTimer = window.setTimeout(() => {
      if (scene.scrollDown) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }, Math.round(scene.durationMs * 0.82));

    const progressTimer = window.setInterval(() => {
      const elapsed = Date.now() - sceneStartRef.current;
      const pct = Math.min(100, (elapsed / scene.durationMs) * 100);
      setProgress(pct);
      if (elapsed >= scene.durationMs) {
        setSceneIndex((prev) => (prev + 1) % scenes.length);
      }
    }, 120);

    return () => {
      window.clearTimeout(tabTimer);
      window.clearTimeout(scrollDownTimer);
      window.clearTimeout(scrollUpTimer);
      window.clearInterval(progressTimer);
    };
  }, [enabled, isPlaying, isAuthenticated, navigate, sceneIndex, scenes]);

  // Global touch / pointer / scroll / key listener:
  // Any user interaction pauses auto-tour immediately & starts/resets 15-second idle timer!
  useEffect(() => {
    if (!enabled) {
      return;
    }

    const handleUserActivity = (ev: Event) => {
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

  // 15-second idle countdown while paused -> automatically resumes Stay Screen!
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

      {/* Floating Stay Screen HUD */}
      {enabled && isAuthenticated && (
        <div
          data-stay-hud="true"
          className={`fixed z-50 transition-all ${
            isPlaying
              ? 'bottom-20 lg:bottom-5 left-1/2 -translate-x-1/2 w-[calc(100%-24px)] max-w-xl'
              : 'bottom-20 lg:bottom-5 right-4 max-w-sm'
          }`}
        >
          {isPlaying ? (
            <div className="rounded-2xl bg-slate-900/92 text-white backdrop-blur-xl border border-white/15 shadow-2xl overflow-hidden">
              {/* Progress Bar */}
              <div className="h-1 bg-white/15 w-full">
                <div
                  className="h-full bg-emerald-400 transition-all duration-150"
                  style={{ width: `${progress}%` }}
                />
              </div>

              <div className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="relative flex h-2.5 w-2.5 shrink-0">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
                    </span>
                    <p className="text-xs font-bold text-emerald-300 truncate">
                      Mode Stay Screen ({sceneIndex + 1}/{scenes.length}) · {currentScene.label}
                    </p>
                  </div>
                  <p className="text-[11px] text-slate-300 truncate mt-0.5">
                    {currentScene.subtitle} · <span className="text-white font-semibold">Sentuh layar untuk coba langsung</span>
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    title="Jeda"
                    onClick={togglePlayPause}
                    className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                  >
                    <Pause className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Fitur Berikutnya"
                    onClick={nextScene}
                    className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title={isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'}
                    onClick={toggleFullscreen}
                    className="hidden sm:inline-flex p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                  >
                    {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    title="Matikan Mode Stay Screen"
                    onClick={stopStayScreen}
                    className="p-2 rounded-xl bg-rose-500/80 hover:bg-rose-500 text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-slate-900/92 text-white backdrop-blur-xl border border-emerald-400/40 shadow-xl px-3.5 py-2.5 flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
                <Video className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-white leading-tight">Mode Interaktif Aktif</p>
                <p className="text-[11px] text-emerald-300">
                  Auto-showcase lanjut dalam <strong>{idleSecondsLeft} dtk</strong>
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  title="Lanjutkan Stay Screen Sekarang"
                  onClick={togglePlayPause}
                  className="p-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="Matikan Stay Screen"
                  onClick={stopStayScreen}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-rose-500 text-white cursor-pointer"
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

