import { useEffect, useState } from 'react';
import {
  CheckCheck,
  Inbox,
  Mail,
  MessageCircle,
  Sparkles,
  X,
} from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';

interface NotificationDemoOverlayProps {
  open: boolean;
  onClose?: () => void;
  reportPreview?: string | null;
  recipientEmail?: string;
  recipientName?: string;
  isStayScreenScene?: boolean;
}

const DEFAULT_REPORT_SNIPPET = [
  'LAPORAN HARIAN KEBUN — APP AGRONEX',
  'Lahan: Kebun Agro Lembang Utama',
  '--------------------------------',
  '• Cabai Blok A: 34 HST (Vegetatif Lanjut)',
  '• Tomat GH-B: 52 HST (Berbuah)',
  '• Sensor SoilSense: Lembap 49.6% · pH 6.4 · EC 1.6',
  '• Otomasi 24 Jam: 2x Siram & Fertigasi AB-Mix',
  '• Keuangan Bulan Ini: Laba Bersih Rp 6.715.000',
];

export function NotificationDemoOverlay({
  open,
  onClose,
  reportPreview,
  recipientEmail = 'dummy1@agronex.id',
  recipientName = 'dummy1',
  isStayScreenScene = false,
}: NotificationDemoOverlayProps) {
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (!open) {
      setStep(0);
      return;
    }

    setStep(1);
    const t2 = window.setTimeout(() => setStep(2), 900);
    const t3 = window.setTimeout(() => setStep(3), 2400);
    const t4 = window.setTimeout(() => setStep(4), 4000);
    const t5 = window.setTimeout(() => setStep(5), 5400);

    return () => {
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
      window.clearTimeout(t5);
    };
  }, [open]);

  if (!open) {
    return null;
  }

  const formattedLines = reportPreview
    ? reportPreview.split('\n').slice(0, 12).join('\n')
    : DEFAULT_REPORT_SNIPPET.join('\n');

  const todayStr = new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  return (
    <div
      data-stay-hud={isStayScreenScene ? undefined : 'true'}
      className="fixed inset-0 z-40 bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
    >
      <div className="w-full max-w-5xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-auto animate-page-in">
        {/* Header Bar */}
        <div className="px-5 py-3.5 bg-gradient-to-r from-emerald-700 via-emerald-600 to-teal-600 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white p-1.5 flex items-center justify-center shrink-0">
              <BrandLogo size="sm" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-100">
                Simulasi Real-Time Notifikasi Masuk
              </p>
              <h2 className="text-sm sm:text-base font-extrabold truncate">
                Laporan Harian Email &amp; Chatbot WhatsApp APP AGRONEX
              </h2>
            </div>
          </div>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="tap-scale p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer shrink-0"
              title="Tutup Pratinjau"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Body: 2 Columns (Left: WhatsApp Phone Mockup, Right: Email Inbox Mockup) */}
        <div className="p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 bg-slate-50">
          {/* KOLOM KIRI: MOCKUP HP WHATSAPP + CHATBOT AI */}
          <div className="lg:col-span-5 flex flex-col items-center">
            <div className="w-full max-w-[330px] rounded-[28px] bg-slate-900 p-2.5 shadow-xl border-2 border-slate-800">
              {/* Notch */}
              <div className="w-24 h-1.5 rounded-full bg-slate-700 mx-auto mb-2" />

              {/* Layar WhatsApp */}
              <div className="rounded-[20px] overflow-hidden bg-[#efeae2] flex flex-col h-[415px] relative">
                {/* Push Notification Banner */}
                <div
                  className={`absolute top-2 inset-x-2 z-20 transition-all duration-500 ${
                    step === 1
                      ? 'opacity-100 translate-y-0'
                      : 'opacity-0 -translate-y-4 pointer-events-none'
                  }`}
                >
                  <div className="rounded-2xl bg-white/95 backdrop-blur-md shadow-lg border border-slate-200 px-3 py-2 flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
                      <MessageCircle className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-slate-900 flex items-center justify-between">
                        <span>WhatsApp · APP AGRONEX</span>
                        <span className="text-[9px] text-emerald-600 ml-2">Baru saja</span>
                      </p>
                      <p className="text-[10px] text-slate-600 truncate">
                        Laporan Harian Kebun Anda telah masuk...
                      </p>
                    </div>
                  </div>
                </div>

                {/* WhatsApp Chat Header */}
                <div className="bg-[#075e54] text-white px-3.5 py-2.5 flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-white p-1 flex items-center justify-center shrink-0">
                    <BrandLogo size="sm" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold leading-tight truncate">APP AGRONEX · Asisten TERRA</p>
                    <p className="text-[10px] text-emerald-200">
                      {step === 4 ? 'sedang mengetik...' : 'online · Bot & Laporan Otomatis'}
                    </p>
                  </div>
                </div>

                {/* Chat Bubbles */}
                <div className="flex-1 p-2.5 space-y-2 overflow-y-auto text-[10.5px] leading-snug">
                  {/* Bubble 1: Laporan Harian Otomatis Masuk */}
                  <div
                    className={`transition-all duration-500 ${
                      step >= 2 ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'
                    }`}
                  >
                    <div className="bg-white rounded-2xl rounded-tl-sm px-3 py-2 shadow-2xs max-w-[94%] text-slate-800 border border-slate-200/70">
                      <p className="font-bold text-emerald-800 mb-1">
                        Laporan Harian Kebun — 07:00 WIB
                      </p>
                      <pre className="whitespace-pre-wrap font-sans text-[10px] text-slate-700 leading-relaxed">
                        {formattedLines}
                      </pre>
                      <p className="text-[9px] text-slate-400 text-right mt-1">07:00</p>
                    </div>
                  </div>

                  {/* Bubble 2: Petani Bertanya via WhatsApp */}
                  {step >= 3 && (
                    <div className="flex justify-end animate-page-in">
                      <div className="bg-[#dcf8c6] rounded-2xl rounded-tr-sm px-3 py-2 shadow-2xs max-w-[85%] text-slate-900">
                        <p>Daun cabai Blok A agak melengkung siang ini, perlu tambah siram?</p>
                        <p className="text-[9px] text-emerald-800/70 text-right mt-0.5 flex items-center justify-end gap-0.5">
                          <span>12:18</span>
                          <CheckCheck className="w-3 h-3 text-sky-600" />
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Bubble 3: Typing indicator */}
                  {step === 4 && (
                    <div className="bg-white rounded-2xl rounded-tl-sm px-3 py-2 shadow-2xs inline-flex items-center gap-1.5 text-slate-500 animate-pulse">
                      <Sparkles className="w-3 h-3 text-emerald-600" />
                      <span>Asisten AI TERRA menganalisis sensor Blok A...</span>
                    </div>
                  )}

                  {/* Bubble 4: Balasan Chatbot AI WhatsApp */}
                  {step >= 5 && (
                    <div className="animate-page-in">
                      <div className="bg-white rounded-2xl rounded-tl-sm px-3 py-2 shadow-2xs max-w-[94%] text-slate-800 border border-emerald-200">
                        <p className="font-bold text-emerald-800 flex items-center gap-1 mb-0.5">
                          <Sparkles className="w-3 h-3" /> Asisten AI TERRA
                        </p>
                        <p>
                          Berdasarkan <strong>SoilSense Blok A (34 HST)</strong>, kelembapan sempat turun ke 41%.
                          Disarankan tambah <strong>irigasi tetes 6 menit</strong> pukul 12:30 WIB agar tajuk kembali
                          segar.
                        </p>
                        <p className="text-[9px] text-slate-400 text-right mt-1">12:18</p>
                      </div>
                    </div>
                  )}
                </div>

                {/* Fake WA Input Footer */}
                <div className="bg-[#f0f2f5] px-2.5 py-2 border-t border-slate-200 flex items-center gap-2 text-[10px] text-slate-500">
                  <div className="flex-1 bg-white rounded-full px-3 py-1.5 border border-slate-200 truncate">
                    Ketik /bot agronex, lalu LAPORAN, SENSOR, atau tanya AI...
                  </div>
                  <span className="w-7 h-7 rounded-full bg-[#075e54] text-white flex items-center justify-center shrink-0">
                    <MessageCircle className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>
            </div>
            <p className="mt-2.5 text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <MessageCircle className="w-4 h-4 text-emerald-600" />
              WhatsApp Notifikasi &amp; Chatbot AI Interaktif
            </p>
          </div>

          {/* KOLOM KANAN: MOCKUP INBOX EMAIL LAPORAN HARIAN */}
          <div className="lg:col-span-7 flex flex-col justify-between">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex-1 flex flex-col">
              {/* Email Client Toolbar */}
              <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
                  <Inbox className="w-4 h-4 text-emerald-600" />
                  <span>Kotak Masuk Email ({recipientEmail})</span>
                </div>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold transition-all duration-500 ${
                    step >= 2
                      ? 'bg-emerald-100 text-emerald-800 scale-100 opacity-100'
                      : 'bg-slate-200 text-slate-500 scale-95 opacity-60'
                  }`}
                >
                  <Mail className="w-3 h-3" /> 1 Email Baru Masuk
                </span>
              </div>

              {/* Email Content Preview */}
              <div className="p-4 sm:p-5 space-y-3 flex-1">
                <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100">
                  <div>
                    <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                      Laporan Harian Kebun APP AGRONEX — {todayStr}
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Dari: <strong className="text-slate-700">APP AGRONEX (Platform TERRA)</strong> &lt;notifikasi@agronex.id&gt;
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Kepada: <strong className="text-slate-700">{recipientName}</strong> &lt;{recipientEmail}&gt;
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold shrink-0">
                    Otomatis · 07:00 WIB
                  </span>
                </div>

                {/* Styled HTML Email Card Inside Inbox */}
                <div
                  className={`rounded-2xl border border-slate-200 overflow-hidden transition-all duration-500 ${
                    step >= 2 ? 'opacity-100 translate-y-0' : 'opacity-40 translate-y-2'
                  }`}
                >
                  <div className="bg-emerald-600 px-4 py-3 text-white flex items-center justify-between">
                    <div>
                      <p className="text-xs font-extrabold tracking-wide">APP AGRONEX</p>
                      <p className="text-[10px] text-emerald-100">
                        Platform TERRA · Laporan Operasional Harian Otomatis
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-white/20 text-[10px] font-bold">Terkirim</span>
                  </div>

                  <div className="p-4 bg-slate-50/70 space-y-3">
                    <p className="text-xs text-slate-700">
                      Halo <strong>{recipientName}</strong>, berikut ringkasan kondisi kebun Anda pagi ini:
                    </p>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                      <div className="bg-white rounded-xl border border-slate-200 p-2.5">
                        <p className="text-[10px] text-slate-500 font-semibold">Siklus Aktif</p>
                        <p className="text-sm font-extrabold text-emerald-700 mt-0.5">3 Blok</p>
                      </div>
                      <div className="bg-white rounded-xl border border-slate-200 p-2.5">
                        <p className="text-[10px] text-slate-500 font-semibold">Sensor Online</p>
                        <p className="text-sm font-extrabold text-emerald-700 mt-0.5">4 / 4 Unit</p>
                      </div>
                      <div className="bg-white rounded-xl border border-slate-200 p-2.5">
                        <p className="text-[10px] text-slate-500 font-semibold">Kelembapan</p>
                        <p className="text-sm font-extrabold text-slate-900 mt-0.5">49.6%</p>
                      </div>
                      <div className="bg-white rounded-xl border border-slate-200 p-2.5">
                        <p className="text-[10px] text-slate-500 font-semibold">Laba Bulan Ini</p>
                        <p className="text-sm font-extrabold text-emerald-700 mt-0.5">Rp 6,7 Jt</p>
                      </div>
                    </div>

                    <div className="bg-white rounded-xl border border-slate-200 p-3 text-[11px] text-slate-700 space-y-1">
                      <p className="font-bold text-slate-900">Ringkasan Tindakan &amp; Jadwal Hari Ini:</p>
                      <p>• Irigasi Tetes Blok A (Cabai 34 HST) terjadwal otomatis 06:30 WIB — <strong>Selesai</strong>.</p>
                      <p>• Fertigasi AB-Mix Greenhouse B (Tomat 52 HST) stabil pada <strong>EC 2.0 mS/cm</strong>.</p>
                      <p>• Jadwal Pendampingan Ahli terdekat terkonfirmasi otomatis di kalender kebun.</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <p className="mt-2.5 text-xs font-bold text-slate-700 flex items-center justify-center lg:justify-start gap-1.5">
              <Mail className="w-4 h-4 text-emerald-600" />
              Laporan Harian Otomatis Terkirim ke Email &amp; WhatsApp Setiap Pagi
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
