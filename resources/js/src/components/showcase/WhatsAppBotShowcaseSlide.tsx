import { useEffect, useState } from 'react';
import {
  Bot,
  CheckCheck,
  Cpu,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  Terminal,
  X,
} from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';

interface WhatsAppBotShowcaseSlideProps {
  open: boolean;
  onClose?: () => void;
  isStayScreenScene?: boolean;
}

const COMMAND_CARDS = [
  {
    step: '01',
    cmd: '/bot agronex',
    title: 'Aktifkan Sesi Bot (30 Menit)',
    desc: 'Wajib diketik pertama kali agar bot aktif. Chat pribadi biasa tetap aman tidak diganggu.',
    badge: 'Aktivasi',
  },
  {
    step: '02',
    cmd: 'LAPORAN · SENSOR · BIAYA',
    title: 'Cek Data Kebun Real-Time',
    desc: 'Langsung tarik pembacaan SoilSense, WaterSense 00101, EnviroSense & kas bulan ini.',
    badge: 'Perintah Cepat',
  },
  {
    step: '03',
    cmd: 'Tanya Bebas Agronomi',
    title: 'Dijawab Asisten AI TERRA',
    desc: 'AI membaca umur HST, sensor terbaru & mengingat percakapan lanjutan selama sesi aktif.',
    badge: 'AI Kontekstual',
  },
  {
    step: '04',
    cmd: '/stop',
    title: 'Matikan Sesi Kapan Saja',
    desc: 'Hentikan sesi bot secara instan — chat WhatsApp kembali normal tanpa balasan otomatis.',
    badge: 'Privasi Aman',
  },
];

export function WhatsAppBotShowcaseSlide({
  open,
  onClose,
  isStayScreenScene = false,
}: WhatsAppBotShowcaseSlideProps) {
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (!open) {
      setStep(0);
      return;
    }

    setStep(1);
    const timers = [
      window.setTimeout(() => setStep(2), 1600),
      window.setTimeout(() => setStep(3), 3800),
      window.setTimeout(() => setStep(4), 5600),
      window.setTimeout(() => setStep(5), 8000),
      window.setTimeout(() => setStep(6), 9600),
      window.setTimeout(() => setStep(7), 12200),
    ];

    return () => {
      for (const id of timers) {
        window.clearTimeout(id);
      }
    };
  }, [open]);

  if (!open) {
    return null;
  }

  const activeStepHighlight =
    step <= 2 ? 0 : step <= 4 ? 1 : step <= 6 ? 2 : 3;

  return (
    <div
      data-stay-hud={isStayScreenScene ? undefined : 'true'}
      className="fixed inset-0 z-40 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
    >
      <div className="w-full max-w-6xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-auto animate-page-in">
        {/* Header Slide */}
        <div className="px-5 sm:px-7 py-4 bg-gradient-to-r from-[#075e54] via-[#128c7e] to-[#166534] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white p-1.5 flex items-center justify-center shrink-0 shadow-sm">
              <BrandLogo size="sm" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-extrabold uppercase tracking-widest text-emerald-100 flex items-center gap-1.5">
                <Bot className="w-3.5 h-3.5" />
                Fitur Unggulan · Asisten Kebun 24 Jam via WhatsApp
              </p>
              <h2 className="text-base sm:text-xl font-extrabold tracking-tight truncate">
                Chatbot AI WhatsApp APP AGRONEX (Platform TERRA)
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden md:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 border border-white/25 text-xs font-bold">
              <span className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse" />
              Online 24/7 · Fonnte + Gemini AI
            </span>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="tap-scale p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer"
                title="Tutup Slide"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Konten 2 Kolom: Kiri Panduan Cara Panggil Bot, Kanan Simulasi Live HP WhatsApp */}
        <div className="p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 bg-slate-50">
          {/* KOLOM KIRI: CARA MEMANGGIL & KEUNGGULAN BOT */}
          <div className="lg:col-span-7 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 text-[11px] font-extrabold uppercase tracking-wide">
                    <Terminal className="w-3 h-3" /> Cara Memanggil Bot di WhatsApp
                  </span>
                  <h3 className="text-base sm:text-lg font-extrabold text-slate-900 mt-1">
                    Cukup 1 Perintah <code className="px-2 py-0.5 rounded-lg bg-emerald-700 text-white font-mono text-sm">/bot agronex</code> Langsung Tersambung ke Kebun
                  </h3>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {COMMAND_CARDS.map((card, idx) => {
                  const isActive = idx === activeStepHighlight;
                  return (
                    <div
                      key={card.step}
                      className={`rounded-2xl p-3.5 border transition-all duration-500 ${
                        isActive
                          ? 'bg-emerald-50 border-emerald-500 shadow-md ring-2 ring-emerald-500/20'
                          : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span
                          className={`inline-flex items-center justify-center w-6 h-6 rounded-lg text-[11px] font-extrabold ${
                            isActive ? 'bg-emerald-700 text-white' : 'bg-slate-900 text-white'
                          }`}
                        >
                          {card.step}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            isActive
                              ? 'bg-emerald-700 text-white'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {card.badge}
                        </span>
                      </div>
                      <p className="font-mono text-xs sm:text-sm font-extrabold text-emerald-800 bg-emerald-100/70 inline-block px-2 py-0.5 rounded-md">
                        {card.cmd}
                      </p>
                      <p className="text-xs sm:text-sm font-bold text-slate-900 mt-1.5">{card.title}</p>
                      <p className="text-[11px] text-slate-600 leading-relaxed mt-0.5">{card.desc}</p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Strip Keunggulan Bawah */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="rounded-xl bg-white border border-slate-200 p-3 flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                  <Cpu className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-extrabold text-slate-900">Data Sensor Live</p>
                  <p className="text-[10.5px] text-slate-600">SoilSense, WaterSense 00101 &amp; EnviroSense otomatis terbaca.</p>
                </div>
              </div>
              <div className="rounded-xl bg-white border border-slate-200 p-3 flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-teal-100 text-teal-800 flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-extrabold text-slate-900">Ingat Percakapan</p>
                  <p className="text-[10.5px] text-slate-600">Tanya lanjutan tanpa mengulang konteks selama sesi 30 menit.</p>
                </div>
              </div>
              <div className="rounded-xl bg-white border border-slate-200 p-3 flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-800 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-extrabold text-slate-900">Anti-Spam Chat</p>
                  <p className="text-[10.5px] text-slate-600">Chat pribadi &amp; grup aman — bot hanya aktif jika dipanggil.</p>
                </div>
              </div>
            </div>
          </div>

          {/* KOLOM KANAN: SIMULASI HP WHATSAPP INTERAKTIF */}
          <div className="lg:col-span-5 flex flex-col items-center justify-center">
            <div className="w-full max-w-[350px] rounded-[30px] bg-slate-900 p-2.5 shadow-2xl border-2 border-slate-800">
              {/* Notch */}
              <div className="w-24 h-1.5 rounded-full bg-slate-700 mx-auto mb-2" />

              {/* Layar WhatsApp */}
              <div className="rounded-[22px] overflow-hidden bg-[#efeae2] flex flex-col h-[455px]">
                {/* Header Chat WA */}
                <div className="bg-[#075e54] text-white px-3.5 py-2.5 flex items-center gap-2.5 shrink-0">
                  <div className="w-8 h-8 rounded-full bg-white p-1 flex items-center justify-center shrink-0">
                    <BrandLogo size="sm" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold leading-tight truncate">APP AGRONEX · Asisten AI</p>
                    <p className="text-[10px] text-emerald-200">
                      {step === 5 ? 'sedang menganalisis sensor...' : 'online · Ketik /bot agronex'}
                    </p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/30 border border-emerald-300/40 text-[9px] font-bold">
                    AI BOT
                  </span>
                </div>

                {/* Chat Bubbles Animasi Step-by-Step */}
                <div className="flex-1 p-2.5 space-y-2 overflow-y-auto text-[10.5px] leading-snug">
                  {/* Step 1: Petani panggil /bot agronex */}
                  {step >= 1 && (
                    <div className="flex justify-end animate-page-in">
                      <div className="bg-[#dcf8c6] rounded-2xl rounded-tr-sm px-3 py-1.5 shadow-2xs max-w-[82%] text-slate-900">
                        <p className="font-mono font-bold text-emerald-950">/bot agronex</p>
                        <p className="text-[9px] text-emerald-800/70 text-right mt-0.5 flex items-center justify-end gap-0.5">
                          <span>09:00</span>
                          <CheckCheck className="w-3 h-3 text-sky-600" />
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Step 2: Bot aktif & tampilkan menu */}
                  {step >= 2 && (
                    <div className="animate-page-in">
                      <div className="bg-white rounded-2xl rounded-tl-sm px-3 py-2 shadow-2xs max-w-[92%] text-slate-800 border border-emerald-200">
                        <p className="font-bold text-emerald-800">Chatbot AI APP AGRONEX AKTIF (30 Menit)</p>
                        <p className="mt-1 text-slate-700">
                          1. <strong>LAPORAN</strong> · 2. <strong>SENSOR</strong> · 3. <strong>BIAYA</strong>
                          <br />
                          4. Atau langsung tanya <strong>Asisten AI TERRA</strong>.
                        </p>
                        <p className="text-[9px] text-slate-400 text-right mt-1">09:00</p>
                      </div>
                    </div>
                  )}

                  {/* Step 3: Petani ketik SENSOR */}
                  {step >= 3 && (
                    <div className="flex justify-end animate-page-in">
                      <div className="bg-[#dcf8c6] rounded-2xl rounded-tr-sm px-3 py-1.5 shadow-2xs max-w-[82%] text-slate-900">
                        <p className="font-bold">SENSOR</p>
                        <p className="text-[9px] text-emerald-800/70 text-right mt-0.5 flex items-center justify-end gap-0.5">
                          <span>09:01</span>
                          <CheckCheck className="w-3 h-3 text-sky-600" />
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Step 4: Bot kirim snapshot sensor IoT */}
                  {step >= 4 && (
                    <div className="animate-page-in">
                      <div className="bg-white rounded-2xl rounded-tl-sm px-3 py-2 shadow-2xs max-w-[94%] text-slate-800 border border-slate-200">
                        <p className="font-bold text-slate-900">MONITORING SENSOR TERBARU</p>
                        <p className="text-[10px] text-emerald-700 font-semibold">Perangkat Aktif: 6/6 online</p>
                        <div className="mt-1 space-y-0.5 text-[10px] text-slate-700">
                          <p>• Kelembapan Tanah: <strong>49.6%</strong> (SoilSense A)</p>
                          <p>• pH Air: <strong>6.4 pH</strong> · TDS: <strong>580 ppm</strong> (Sensor Air 00101)</p>
                          <p>• Suhu Udara: <strong>22.9°C</strong> · RH: <strong>76.2%</strong> (EnviroSense)</p>
                        </div>
                        <p className="text-[9px] text-slate-400 text-right mt-1">09:01</p>
                      </div>
                    </div>
                  )}

                  {/* Step 5: Petani tanya AI + typing indicator */}
                  {step >= 5 && (
                    <div className="flex justify-end animate-page-in">
                      <div className="bg-[#dcf8c6] rounded-2xl rounded-tr-sm px-3 py-1.5 shadow-2xs max-w-[86%] text-slate-900">
                        <p>Tanah Blok A 49.6%, perlu tambah siram cabai 34 HST?</p>
                        <p className="text-[9px] text-emerald-800/70 text-right mt-0.5 flex items-center justify-end gap-0.5">
                          <span>09:02</span>
                          <CheckCheck className="w-3 h-3 text-sky-600" />
                        </p>
                      </div>
                    </div>
                  )}

                  {step === 5 && (
                    <div className="bg-white rounded-2xl rounded-tl-sm px-3 py-1.5 shadow-2xs inline-flex items-center gap-1.5 text-slate-500 animate-pulse">
                      <Sparkles className="w-3 h-3 text-emerald-600" />
                      <span>Asisten AI TERRA membaca data Blok A...</span>
                    </div>
                  )}

                  {/* Step 6: Jawaban AI TERRA format WhatsApp rapi */}
                  {step >= 6 && (
                    <div className="animate-page-in">
                      <div className="bg-white rounded-2xl rounded-tl-sm px-3 py-2 shadow-2xs max-w-[94%] text-slate-800 border border-emerald-300">
                        <p className="font-bold text-emerald-800 flex items-center gap-1">
                          <Sparkles className="w-3 h-3" /> Asisten AI TERRA
                        </p>
                        <p className="mt-0.5 text-[10px] text-slate-700">
                          • <strong>Status:</strong> 49.6% sedikit di bawah target SOP cabai 34 HST (55–70%).
                          <br />• <strong>Saran:</strong> Tambah irigasi tetes <strong>6 menit</strong> sebelum jam 13.00 WIB, hindari siram tajuk sore hari.
                        </p>
                        <p className="text-[9px] text-slate-400 text-right mt-1">09:02</p>
                      </div>
                    </div>
                  )}

                  {/* Step 7: /stop matikan sesi */}
                  {step >= 7 && (
                    <div className="flex justify-end animate-page-in">
                      <div className="bg-[#dcf8c6] rounded-2xl rounded-tr-sm px-3 py-1.5 shadow-2xs text-slate-900">
                        <span className="font-mono font-bold text-emerald-950">/stop</span>
                        <span className="text-[9px] text-emerald-800/70 ml-2">Sesi selesai ✓</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Footer Input WA */}
                <div className="bg-[#f0f2f5] px-2.5 py-2 border-t border-slate-200 flex items-center gap-2 text-[10px] text-slate-500 shrink-0">
                  <div className="flex-1 bg-white rounded-full px-3 py-1.5 border border-slate-200 truncate font-mono text-emerald-800">
                    {step < 2 ? '/bot agronex' : step < 4 ? 'SENSOR' : step < 6 ? 'Tanya Asisten AI TERRA...' : '/stop'}
                  </div>
                  <span className="w-7 h-7 rounded-full bg-[#075e54] text-white flex items-center justify-center shrink-0">
                    <MessageCircle className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>
            </div>
            <p className="mt-2.5 text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <MessageCircle className="w-4 h-4 text-emerald-600" />
              Simulasi Interaktif Chatbot AI WhatsApp
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
