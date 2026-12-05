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
import {
  Contrast,
  Mic,
  MicOff,
  RotateCcw,
  Square,
  Type,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { BottomSheet } from '@/components/native/BottomSheet';
import { useToast } from '@/components/native/ToastProvider';

type FontScale = 'normal' | 'large' | 'xlarge';
type SpeechRate = 0.85 | 1 | 1.15;

interface AccessibilityPrefs {
  fontScale: FontScale;
  highContrast: boolean;
  autoSpeak: boolean;
  speechRate: SpeechRate;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
  isFinal: boolean;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface AccessibilityContextValue {
  prefs: AccessibilityPrefs;
  ttsSupported: boolean;
  sttSupported: boolean;
  isSpeaking: boolean;
  isListening: boolean;
  panelOpen: boolean;
  openPanel: () => void;
  closePanel: () => void;
  setFontScale: (scale: FontScale) => void;
  setHighContrast: (enabled: boolean) => void;
  setAutoSpeak: (enabled: boolean) => void;
  setSpeechRate: (rate: SpeechRate) => void;
  resetPrefs: () => void;
  speak: (text: string, options?: { interrupt?: boolean }) => void;
  stopSpeaking: () => void;
  readMainScreen: () => void;
  startListening: (onTranscript: (transcript: string) => void) => void;
  stopListening: () => void;
}

const STORAGE_KEY = 'agronex_a11y_prefs_v1';

const DEFAULT_PREFS: AccessibilityPrefs = {
  fontScale: 'normal',
  highContrast: false,
  autoSpeak: false,
  speechRate: 1,
};

function loadInitialPrefs(): AccessibilityPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return DEFAULT_PREFS;
    }
    const parsed = JSON.parse(raw) as Partial<AccessibilityPrefs>;
    return {
      fontScale: parsed.fontScale === 'large' || parsed.fontScale === 'xlarge' ? parsed.fontScale : 'normal',
      highContrast: Boolean(parsed.highContrast),
      autoSpeak: Boolean(parsed.autoSpeak),
      speechRate: parsed.speechRate === 0.85 || parsed.speechRate === 1.15 ? parsed.speechRate : 1,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function pickIndonesianVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return null;
  }
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) {
    return null;
  }
  return (
    voices.find((v) => v.lang.toLowerCase() === 'id-id' && v.name.toLowerCase().includes('google')) ??
    voices.find((v) => v.lang.toLowerCase().startsWith('id')) ??
    voices.find((v) => v.lang.toLowerCase().startsWith('ms')) ??
    null
  );
}

const AccessibilityContext = createContext<AccessibilityContextValue | null>(null);

export function AccessibilityProvider({ children }: { children: ReactNode }) {
  const { showToast } = useToast();
  const [prefs, setPrefs] = useState<AccessibilityPrefs>(loadInitialPrefs);
  const [panelOpen, setPanelOpen] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const sttSupported = Boolean(getSpeechRecognitionCtor());

  // Persist & apply visual accessibility preferences on <html>
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // ignore storage quota errors
    }

    const html = document.documentElement;
    html.classList.remove('a11y-font-large', 'a11y-font-xlarge', 'a11y-high-contrast');
    if (prefs.fontScale === 'large') {
      html.classList.add('a11y-font-large');
    } else if (prefs.fontScale === 'xlarge') {
      html.classList.add('a11y-font-xlarge');
    }
    if (prefs.highContrast) {
      html.classList.add('a11y-high-contrast');
    }
  }, [prefs]);

  // Preload speech synthesis voices on browsers that load asynchronously
  useEffect(() => {
    if (!ttsSupported) {
      return;
    }
    window.speechSynthesis.getVoices();
    const handleVoicesChanged = () => {
      window.speechSynthesis.getVoices();
    };
    window.speechSynthesis.addEventListener?.('voiceschanged', handleVoicesChanged);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', handleVoicesChanged);
      window.speechSynthesis.cancel();
    };
  }, [ttsSupported]);

  const stopSpeaking = useCallback(() => {
    if (!ttsSupported) {
      return;
    }
    window.speechSynthesis.cancel();
    setIsSpeaking(false);
  }, [ttsSupported]);

  const speak = useCallback(
    (text: string, options?: { interrupt?: boolean }) => {
      const cleaned = text.replace(/\s+/g, ' ').trim();
      if (!cleaned) {
        return;
      }
      if (!ttsSupported) {
        showToast('Perangkat/browser ini belum mendukung pembaca suara otomatis.', 'error');
        return;
      }

      if (options?.interrupt !== false) {
        window.speechSynthesis.cancel();
      }

      const utterance = new SpeechSynthesisUtterance(cleaned);
      utterance.lang = 'id-ID';
      utterance.rate = prefs.speechRate;
      utterance.pitch = 1;

      const idVoice = pickIndonesianVoice();
      if (idVoice) {
        utterance.voice = idVoice;
      }

      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);

      setIsSpeaking(true);
      window.speechSynthesis.speak(utterance);
    },
    [prefs.speechRate, showToast, ttsSupported],
  );

  const readMainScreen = useCallback(() => {
    const main = document.getElementById('main-content');
    if (!main) {
      return;
    }
    const blocks = Array.from(main.querySelectorAll('h1, h2, h3, p, li'))
      .filter((el) => (el as HTMLElement).offsetParent !== null)
      .map((el) => (el.textContent ?? '').replace(/\s+/g, ' ').trim())
      .filter((t) => t.length > 6);

    const unique: string[] = [];
    for (const line of blocks) {
      if (!unique.includes(line)) {
        unique.push(line);
      }
      if (unique.join('. ').length > 900) {
        break;
      }
    }

    if (unique.length === 0) {
      showToast('Tidak ada teks panduan pada layar ini untuk dibacakan.', 'info');
      return;
    }

    speak(unique.join('. '));
  }, [showToast, speak]);

  const stopListening = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
    setIsListening(false);
  }, []);

  const startListening = useCallback(
    (onTranscript: (transcript: string) => void) => {
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        showToast('Input suara mikrofon didukung di Chrome, Edge, dan Safari terbaru.', 'error');
        return;
      }

      stopSpeaking();
      stopListening();

      try {
        const rec = new Ctor();
        rec.lang = 'id-ID';
        rec.interimResults = false;
        rec.maxAlternatives = 1;
        rec.continuous = false;

        rec.onresult = (event) => {
          const transcript = event.results[0]?.[0]?.transcript?.trim() ?? '';
          setIsListening(false);
          recognitionRef.current = null;
          if (transcript) {
            onTranscript(transcript);
          }
        };

        rec.onerror = (event) => {
          setIsListening(false);
          recognitionRef.current = null;
          if (event.error === 'not-allowed') {
            showToast('Izin mikrofon ditolak. Aktifkan izin mikrofon di browser untuk perintah suara.', 'error');
          } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
            showToast('Suara belum terbaca jelas. Silakan coba ucapkan kembali.', 'error');
          }
        };

        rec.onend = () => {
          setIsListening(false);
          recognitionRef.current = null;
        };

        recognitionRef.current = rec;
        setIsListening(true);
        rec.start();
      } catch {
        setIsListening(false);
        showToast('Gagal memulai mikrofon. Coba ulangi beberapa detik lagi.', 'error');
      }
    },
    [showToast, stopListening, stopSpeaking],
  );

  const setFontScale = useCallback((fontScale: FontScale) => {
    setPrefs((prev) => ({ ...prev, fontScale }));
  }, []);

  const setHighContrast = useCallback((highContrast: boolean) => {
    setPrefs((prev) => ({ ...prev, highContrast }));
  }, []);

  const setAutoSpeak = useCallback((autoSpeak: boolean) => {
    setPrefs((prev) => ({ ...prev, autoSpeak }));
  }, []);

  const setSpeechRate = useCallback((speechRate: SpeechRate) => {
    setPrefs((prev) => ({ ...prev, speechRate }));
  }, []);

  const resetPrefs = useCallback(() => {
    stopSpeaking();
    setPrefs(DEFAULT_PREFS);
    showToast('Pengaturan aksesibilitas dikembalikan ke standar.', 'info');
  }, [showToast, stopSpeaking]);

  const value = useMemo<AccessibilityContextValue>(
    () => ({
      prefs,
      ttsSupported,
      sttSupported,
      isSpeaking,
      isListening,
      panelOpen,
      openPanel: () => setPanelOpen(true),
      closePanel: () => setPanelOpen(false),
      setFontScale,
      setHighContrast,
      setAutoSpeak,
      setSpeechRate,
      resetPrefs,
      speak,
      stopSpeaking,
      readMainScreen,
      startListening,
      stopListening,
    }),
    [
      isListening,
      isSpeaking,
      panelOpen,
      prefs,
      readMainScreen,
      resetPrefs,
      setAutoSpeak,
      setFontScale,
      setHighContrast,
      setSpeechRate,
      speak,
      startListening,
      stopListening,
      stopSpeaking,
      sttSupported,
      ttsSupported,
    ],
  );

  return (
    <AccessibilityContext.Provider value={value}>
      {children}

      {/* Floating Stop-Speaking Indicator when Voice is Reading Aloud */}
      {isSpeaking && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-[72px] right-4 z-40 flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl bg-[#14532d] text-white shadow-xl border border-white/20"
        >
          <Volume2 className="w-4 h-4 shrink-0 animate-pulse" />
          <span className="text-xs font-bold">Membacakan panduan...</span>
          <button
            type="button"
            onClick={stopSpeaking}
            aria-label="Hentikan pembacaan suara"
            className="tap-scale inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white text-[#14532d] text-xs font-extrabold cursor-pointer"
          >
            <Square className="w-3 h-3 fill-[#14532d]" /> Stop
          </button>
        </div>
      )}

      {/* Panel Aksesibilitas & Bantuan Suara (ISO 9241-171 / WCAG 2.1 AA) */}
      <BottomSheet
        open={panelOpen}
        onClose={() => setPanelOpen(false)}
        title="Aksesibilitas & Bantuan Suara"
        subtitle="Sesuaikan suara pembaca, kecepatan bicara, ukuran huruf, dan kontras layar kebun"
      >
        <div className="space-y-5">
          {/* 1. Pembaca Suara Bahasa Indonesia */}
          <section className="p-4 rounded-2xl bg-[#e8f0eb] border border-[#c3d6ca] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-[#166534] text-white flex items-center justify-center shrink-0">
                  <Volume2 className="w-5 h-5" />
                </span>
                <div>
                  <p className="text-sm font-extrabold text-slate-900">Pembaca Suara (Bahasa Indonesia)</p>
                  <p className="text-xs text-slate-700">Dengarkan isi layar &amp; takaran pupuk tanpa perlu membaca</p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setPanelOpen(false);
                  readMainScreen();
                }}
                disabled={!ttsSupported}
                className="tap-scale touch-target flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#166534] hover:bg-[#14532d] text-white text-xs sm:text-sm font-extrabold cursor-pointer disabled:opacity-50"
              >
                <Volume2 className="w-4 h-4" /> Bacakan Layar Ini
              </button>

              {isSpeaking && (
                <button
                  type="button"
                  onClick={stopSpeaking}
                  className="tap-scale touch-target inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#b91c1c] text-white text-xs sm:text-sm font-extrabold cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5 fill-white" /> Hentikan
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  speak(
                    'Halo, ini adalah asisten suara APP AGRONEX. Panduan takaran pupuk, kondisi tanah, dan saran kebun siap dibacakan untuk Anda.',
                  )
                }
                disabled={!ttsSupported}
                className="tap-scale touch-target inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-900 border border-slate-300 text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                Tes Suara
              </button>
            </div>

            {/* Kecepatan Bicara */}
            <div>
              <p className="text-xs font-bold text-slate-800 mb-1.5">Kecepatan Suara</p>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { rate: 0.85 as SpeechRate, label: 'Pelan' },
                  { rate: 1 as SpeechRate, label: 'Normal' },
                  { rate: 1.15 as SpeechRate, label: 'Cepat' },
                ].map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    aria-pressed={prefs.speechRate === opt.rate}
                    onClick={() => setSpeechRate(opt.rate)}
                    className={`tap-scale min-h-[44px] rounded-xl text-xs font-extrabold border-2 cursor-pointer ${
                      prefs.speechRate === opt.rate
                        ? 'bg-[#166534] text-white border-[#166534]'
                        : 'bg-white text-slate-800 border-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Toggle Auto-Bacakan */}
            <button
              type="button"
              role="switch"
              aria-checked={prefs.autoSpeak}
              onClick={() => {
                const next = !prefs.autoSpeak;
                setAutoSpeak(next);
                if (next) {
                  speak('Mode bacakan otomatis diaktifkan.');
                } else {
                  stopSpeaking();
                }
              }}
              className="tap-scale w-full min-h-[52px] flex items-center justify-between gap-3 p-3 rounded-xl bg-white border border-slate-300 text-left cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {prefs.autoSpeak ? (
                  <Volume2 className="w-4 h-4 text-[#166534] shrink-0" />
                ) : (
                  <VolumeX className="w-4 h-4 text-slate-500 shrink-0" />
                )}
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-extrabold text-slate-900">Bacakan Otomatis</p>
                  <p className="text-[11px] text-slate-600">
                    Otomatis membacakan hasil Keputusan Cepat &amp; narasi Auto Tutor
                  </p>
                </div>
              </div>
              <span
                className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                  prefs.autoSpeak ? 'bg-[#166534]' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                    prefs.autoSpeak ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </span>
            </button>
          </section>

          {/* 2. Ukuran Huruf */}
          <section className="space-y-2">
            <p className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800 uppercase tracking-wide">
              <Type className="w-4 h-4 text-[#166534]" /> Ukuran Teks Layar
            </p>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'normal' as FontScale, label: 'Standar', sample: 'Aa' },
                { id: 'large' as FontScale, label: 'Besar', sample: 'Aa+' },
                { id: 'xlarge' as FontScale, label: 'Sangat Besar', sample: 'Aa++' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={prefs.fontScale === opt.id}
                  onClick={() => setFontScale(opt.id)}
                  className={`tap-scale min-h-[56px] p-2.5 rounded-xl border-2 text-center cursor-pointer ${
                    prefs.fontScale === opt.id
                      ? 'bg-[#e8f0eb] border-[#166534] text-[#14532d]'
                      : 'bg-white border-slate-300 text-slate-800'
                  }`}
                >
                  <p className="text-sm font-black">{opt.sample}</p>
                  <p className="text-xs font-bold mt-0.5">{opt.label}</p>
                </button>
              ))}
            </div>
          </section>

          {/* 3. Mode Kontras Tinggi (Terik Matahari Kebun) */}
          <button
            type="button"
            role="switch"
            aria-checked={prefs.highContrast}
            onClick={() => setHighContrast(!prefs.highContrast)}
            className="tap-scale w-full min-h-[56px] flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 border-2 border-slate-200 text-left cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                <Contrast className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-slate-900">Kontras Tinggi (Luar Ruangan)</p>
                <p className="text-xs text-slate-600">Tegas &amp; tajam saat dibaca di bawah sinar matahari kebun</p>
              </div>
            </div>
            <span
              className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                prefs.highContrast ? 'bg-[#166534]' : 'bg-slate-300'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                  prefs.highContrast ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </span>
          </button>

          {/* 4. Info Perintah Suara Mikrofon */}
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex items-start gap-2.5 text-xs text-slate-700">
            {sttSupported ? (
              <Mic className="w-4 h-4 text-[#166534] shrink-0 mt-0.5" />
            ) : (
              <MicOff className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
            )}
            <p className="leading-relaxed">
              {sttSupported
                ? 'Perintah suara mikrofon siap digunakan! Di halaman Panduan & Keputusan, ketuk tombol "Ucapkan Kondisi" lalu katakan misalnya: "Cabai merah umur 2 minggu 1000 pohon".'
                : 'Mikrofon suara membutuhkan browser Chrome, Edge, atau Safari versi terbaru.'}
            </p>
          </div>

          <button
            type="button"
            onClick={resetPrefs}
            className="tap-scale touch-target w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-xs font-bold text-slate-800 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Kembalikan ke Pengaturan Standar
          </button>
        </div>
      </BottomSheet>
    </AccessibilityContext.Provider>
  );
}

export function useAccessibility(): AccessibilityContextValue {
  const ctx = useContext(AccessibilityContext);
  if (!ctx) {
    throw new Error('useAccessibility must be used within AccessibilityProvider');
  }
  return ctx;
}

