import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  CheckCircle2,
  Copy,
  Download,
  Mail,
  MessageCircle,
  Play,
  Send,
  Smartphone,
  User,
} from 'lucide-react';
import { useAuth } from '@/app/AuthContext';
import { apiRequest, ApiError } from '@/services/apiClient';
import { usePwaInstall } from '@/hooks/usePwaInstall';
import { useToast } from '@/components/native/ToastProvider';
import { NotificationDemoOverlay } from '@/components/showcase/NotificationDemoOverlay';
import { WhatsAppBotShowcaseSlide } from '@/components/showcase/WhatsAppBotShowcaseSlide';

interface NotificationPrefData {
  email_enabled: boolean;
  whatsapp_enabled: boolean;
  whatsapp_number: string | null;
  daily_report_enabled: boolean;
  daily_report_time: string;
  alert_sensor_enabled: boolean;
  alert_automation_enabled: boolean;
  alert_mentoring_enabled: boolean;
  whatsapp_chatbot_enabled: boolean;
  last_daily_report_sent_at: string | null;
}

interface NotificationLogItem {
  id: string;
  channel: 'email' | 'whatsapp';
  event_type: string;
  recipient: string;
  subject: string | null;
  status: string;
  provider_response?: Record<string, unknown> | null;
  created_at: string;
}

interface PreferencesPayload {
  preference: NotificationPrefData;
  channels: {
    email_configured: boolean;
    email_mailer: string;
    whatsapp_fonnte_configured: boolean;
    webhook_url: string;
    webhook_url_v1: string;
  };
  daily_report_preview: string;
  recent_logs: NotificationLogItem[];
}

const STATUS_BADGE: Record<string, { label: string; style: string }> = {
  sent: { label: 'Terkirim', style: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  simulated_only: { label: 'Simulasi Berhasil', style: 'bg-teal-50 text-teal-800 border-teal-200' },
  ignored_not_activated: { label: 'Belum Aktif (/bot agronex)', style: 'bg-amber-50 text-amber-800 border-amber-200' },
  disabled_by_user: { label: 'Chatbot Dimatikan', style: 'bg-slate-100 text-slate-700 border-slate-200' },
  skipped_unconfigured: { label: 'Belum Dikonfigurasi', style: 'bg-amber-50 text-amber-800 border-amber-200' },
  failed: { label: 'Gagal', style: 'bg-rose-50 text-rose-800 border-rose-200' },
};

const QUICK_BOT_PROMPTS = [
  { label: '/bot agronex', value: '/bot agronex' },
  { label: 'LAPORAN', value: 'LAPORAN' },
  { label: 'SENSOR', value: 'SENSOR' },
  { label: 'BIAYA', value: 'BIAYA' },
  { label: 'Tanya AI', value: 'Bagaimana kondisi sensor kebun saya saat ini?' },
  { label: '/stop', value: '/stop' },
];

export function SettingsPage() {
  const { auth, refreshMe, logout } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const { canInstall, isInstalled, promptInstall } = usePwaInstall();

  const [name, setName] = useState(auth?.user.name ?? '');
  const [phone, setPhone] = useState(auth?.user.phone ?? '');
  const [preferredLanguage, setPreferredLanguage] = useState(auth?.user.preferred_language ?? 'id');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [demoPreviewOpen, setDemoPreviewOpen] = useState(false);
  const [waSlideOpen, setWaSlideOpen] = useState(false);
  const [botPrompt, setBotPrompt] = useState('/bot agronex');
  const [botDeliverReal, setBotDeliverReal] = useState(false);
  const [botReply, setBotReply] = useState<{ reply: string; delivery_status: string } | null>(null);

  const [notifForm, setNotifForm] = useState<NotificationPrefData>({
    email_enabled: true,
    whatsapp_enabled: true,
    whatsapp_number: auth?.user.phone ?? '',
    daily_report_enabled: true,
    daily_report_time: '07:00',
    alert_sensor_enabled: true,
    alert_automation_enabled: true,
    alert_mentoring_enabled: true,
    whatsapp_chatbot_enabled: true,
    last_daily_report_sent_at: null,
  });

  const notifQuery = useQuery({
    queryKey: ['notification-preferences'],
    queryFn: () =>
      apiRequest<{ data: PreferencesPayload }>('/notifications/preferences').then((r) => r.data),
  });

  useEffect(() => {
    if (notifQuery.data?.preference) {
      setNotifForm({
        ...notifQuery.data.preference,
        whatsapp_number: notifQuery.data.preference.whatsapp_number ?? '',
      });
    }
  }, [notifQuery.data?.preference]);

  const saveNotifMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ message: string }>('/notifications/preferences', {
        method: 'PUT',
        body: {
          email_enabled: notifForm.email_enabled,
          whatsapp_enabled: notifForm.whatsapp_enabled,
          whatsapp_number: notifForm.whatsapp_number || null,
          daily_report_enabled: notifForm.daily_report_enabled,
          daily_report_time: notifForm.daily_report_time,
          alert_sensor_enabled: notifForm.alert_sensor_enabled,
          alert_automation_enabled: notifForm.alert_automation_enabled,
          alert_mentoring_enabled: notifForm.alert_mentoring_enabled,
          whatsapp_chatbot_enabled: notifForm.whatsapp_chatbot_enabled,
        },
      }),
    onSuccess: (res) => {
      showToast(res.message, 'success');
      void queryClient.invalidateQueries({ queryKey: ['notification-preferences'] });
    },
    onError: (err) => showToast(err instanceof ApiError ? err.message : 'Gagal menyimpan pengaturan notifikasi.', 'error'),
  });

  const sendDailyReportMutation = useMutation({
    mutationFn: (channel: 'all' | 'email' | 'whatsapp') =>
      apiRequest<{ message: string }>('/notifications/daily-report/send', {
        method: 'POST',
        body: { channel },
      }),
    onSuccess: (res) => {
      showToast(res.message, 'success');
      void queryClient.invalidateQueries({ queryKey: ['notification-preferences'] });
    },
    onError: (err) => showToast(err instanceof ApiError ? err.message : 'Gagal mengirim laporan harian.', 'error'),
  });

  const sendTestMutation = useMutation({
    mutationFn: (channel: 'email' | 'whatsapp') =>
      apiRequest<{ message: string }>('/notifications/test', {
        method: 'POST',
        body: {
          channel,
          target_phone: channel === 'whatsapp' ? notifForm.whatsapp_number || null : null,
        },
      }),
    onSuccess: (res) => {
      showToast(res.message, 'info');
      void queryClient.invalidateQueries({ queryKey: ['notification-preferences'] });
    },
    onError: (err) => showToast(err instanceof ApiError ? err.message : 'Gagal mengirim pesan uji coba.', 'error'),
  });

  const simulateBotMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ message: string; data: { reply: string; delivery_status: string } }>(
        '/notifications/whatsapp-bot/simulate',
        {
          method: 'POST',
          body: {
            message: botPrompt,
            sender_phone: notifForm.whatsapp_number || null,
            deliver_to_whatsapp: botDeliverReal,
          },
        },
      ),
    onSuccess: (res) => {
      setBotReply(res.data);
      showToast(res.message, 'success');
      void queryClient.invalidateQueries({ queryKey: ['notification-preferences'] });
    },
    onError: (err) => showToast(err instanceof ApiError ? err.message : 'Gagal menguji Chatbot WhatsApp.', 'error'),
  });

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await apiRequest('/auth/profile', {
        method: 'PUT',
        body: { name, phone: phone || null, preferred_language: preferredLanguage },
      });
      await refreshMe();
      showToast('Profil akun berhasil diperbarui.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal memperbarui profil.');
    } finally {
      setSaving(false);
    }
  };

  const copyWebhook = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      showToast('URL Webhook Fonnte disalin ke papan klip.', 'success');
    } catch {
      showToast('Gagal menyalin URL.', 'error');
    }
  };

  const channels = notifQuery.data?.channels;
  const recentLogs = notifQuery.data?.recent_logs ?? [];

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
          Pengaturan, Notifikasi &amp; PWA
        </h1>
        <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
          Kelola profil akun, notifikasi Email &amp; WhatsApp (Fonnte), Laporan Harian otomatis, Chatbot WhatsApp, dan
          pemasangan PWA.
        </p>
      </div>

      {/* SECTION 1: PROFIL AKUN */}
      <form onSubmit={handleSave} className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-4 shadow-2xs">
        <h2 className="font-bold text-slate-900 flex items-center gap-2">
          <User className="w-4 h-4 text-emerald-600" /> Profil Akun
        </h2>
        {error && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>
        )}
        <div>
          <label className="block text-xs font-semibold text-slate-700">Nama Lengkap</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Nomor Telepon</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Bahasa Pilihan</label>
            <select
              value={preferredLanguage}
              onChange={(e) => setPreferredLanguage(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
            >
              <option value="id">Bahasa Indonesia</option>
              <option value="en">English</option>
            </select>
          </div>
        </div>
        <div className="flex items-center justify-between pt-2 gap-3">
          <button
            type="button"
            onClick={() => void logout()}
            className="tap-scale px-4 py-2.5 rounded-xl text-sm font-semibold text-red-600 bg-red-50 hover:bg-red-100 cursor-pointer"
          >
            Keluar Akun
          </button>
          <button
            type="submit"
            disabled={saving}
            className="tap-scale px-5 py-2.5 rounded-xl text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'Menyimpan...' : 'Simpan Profil'}
          </button>
        </div>
      </form>

      {/* SECTION 2: NOTIFIKASI EMAIL & WHATSAPP (FONNTE) + LAPORAN HARIAN + CHATBOT WA */}
      <section className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-5 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-bold text-slate-900 flex items-center gap-2">
              <Bell className="w-4 h-4 text-emerald-600" />
              Notifikasi Email, WhatsApp (Fonnte) &amp; Laporan Harian
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Terima ringkasan harian kebun ke Email &amp; WhatsApp sekaligus aktifkan Chatbot AI langsung lewat chat
              WhatsApp.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
              <Mail className="w-3 h-3" /> Email Aktif
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                channels?.whatsapp_fonnte_configured
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              <MessageCircle className="w-3 h-3" />
              {channels?.whatsapp_fonnte_configured ? 'WhatsApp Fonnte Terhubung' : 'Fonnte Belum Diisi'}
            </span>
          </div>
        </div>

        {/* Form Pengaturan Saluran */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveNotifMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nomor WhatsApp Penerima &amp; Chatbot
              </label>
              <input
                type="tel"
                value={notifForm.whatsapp_number ?? ''}
                onChange={(e) => setNotifForm({ ...notifForm, whatsapp_number: e.target.value })}
                placeholder="Contoh: 085862319524 atau 6285862319524"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Jam Kirim Laporan Harian (WIB)</label>
              <input
                type="time"
                value={notifForm.daily_report_time}
                onChange={(e) => setNotifForm({ ...notifForm, daily_report_time: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            {[
              { key: 'email_enabled' as const, label: 'Aktifkan Notifikasi Email', desc: `Kirim ke ${auth?.user.email ?? 'email akun'}` },
              { key: 'whatsapp_enabled' as const, label: 'Aktifkan Notifikasi WhatsApp (Fonnte)', desc: 'Kirim pesan WA ke nomor di atas' },
              { key: 'daily_report_enabled' as const, label: 'Laporan Harian Otomatis', desc: 'Ringkasan HST, sensor, otomasi & keuangan' },
              { key: 'whatsapp_chatbot_enabled' as const, label: 'Aktifkan Chatbot AI di WhatsApp', desc: 'Balas otomatis perintah LAPORAN, SENSOR, BIAYA & tanya AI' },
              { key: 'alert_mentoring_enabled' as const, label: 'Notifikasi Jadwal Pendampingan Ahli', desc: 'Konfirmasi otomatis saat jadwal disetujui' },
              { key: 'alert_automation_enabled' as const, label: 'Notifikasi Sensor & Otomasi', desc: 'Peringatan perangkat atau irigasi penting' },
            ].map(({ key, label, desc }) => (
              <label
                key={key}
                className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer hover:border-emerald-300"
              >
                <input
                  type="checkbox"
                  checked={Boolean(notifForm[key])}
                  onChange={(e) => setNotifForm({ ...notifForm, [key]: e.target.checked })}
                  className="mt-0.5 w-4 h-4 rounded text-emerald-600 border-slate-300"
                />
                <div>
                  <p className="font-bold text-slate-800">{label}</p>
                  <p className="text-[11px] text-slate-500">{desc}</p>
                </div>
              </label>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={saveNotifMutation.isPending}
              className="tap-scale px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold disabled:opacity-50 cursor-pointer"
            >
              {saveNotifMutation.isPending ? 'Menyimpan...' : 'Simpan Pengaturan Notifikasi'}
            </button>
            <button
              type="button"
              disabled={sendDailyReportMutation.isPending}
              onClick={() => sendDailyReportMutation.mutate('all')}
              className="tap-scale inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              {sendDailyReportMutation.isPending ? 'Mengirim...' : 'Kirim Laporan Harian Sekarang'}
            </button>
            <button
              type="button"
              disabled={sendTestMutation.isPending}
              onClick={() => sendTestMutation.mutate('whatsapp')}
              className="tap-scale inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold cursor-pointer"
            >
              <MessageCircle className="w-3.5 h-3.5" /> Tes WhatsApp
            </button>
            <button
              type="button"
              disabled={sendTestMutation.isPending}
              onClick={() => sendTestMutation.mutate('email')}
              className="tap-scale inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-100 text-slate-800 border border-slate-200 text-xs font-bold cursor-pointer"
            >
              <Mail className="w-3.5 h-3.5" /> Tes Email
            </button>
            <button
              type="button"
              onClick={() => setWaSlideOpen(true)}
              className="tap-scale inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-bold cursor-pointer hover:bg-emerald-800"
            >
              <Play className="w-3.5 h-3.5" /> Slide Demo Chatbot WA
            </button>
            <button
              type="button"
              onClick={() => setDemoPreviewOpen(true)}
              className="tap-scale inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-teal-50 text-teal-800 border border-teal-200 text-xs font-bold cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" /> Lihat Demo Notif WA &amp; Email
            </button>
          </div>
        </form>

        {/* Pratinjau Laporan Harian & Info Webhook Chatbot WhatsApp */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-3 border-t border-slate-100">
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-600">
              Pratinjau Laporan Harian Sederhana
            </p>
            <pre className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 text-[11px] leading-relaxed text-slate-700 whitespace-pre-wrap font-sans max-h-60 overflow-y-auto">
              {notifQuery.data?.daily_report_preview ?? 'Memuat pratinjau laporan...'}
            </pre>
          </div>

          <div className="space-y-3">
            <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200 p-4 space-y-2">
              <p className="text-xs font-bold text-emerald-950 flex items-center gap-1.5">
                <MessageCircle className="w-4 h-4 text-emerald-700" />
                Integrasi Chatbot WhatsApp via Fonnte
              </p>
              <p className="text-[11px] text-emerald-900">
                Pasang URL Webhook berikut pada dashboard Fonnte (mendukung metode <strong>GET</strong> &amp;{' '}
                <strong>POST</strong>, aktifkan <em>Autoread: On</em>):
              </p>
              <div className="flex items-center gap-1.5">
                <code className="flex-1 px-2.5 py-1.5 rounded-lg bg-white border border-emerald-200 text-[11px] font-mono text-slate-800 truncate">
                  {channels?.webhook_url ?? '/api/webhook/fonnte'}
                </code>
                <button
                  type="button"
                  onClick={() => void copyWebhook(channels?.webhook_url ?? `${window.location.origin}/api/webhook/fonnte`)}
                  className="tap-scale p-2 rounded-lg bg-emerald-600 text-white cursor-pointer"
                  title="Salin URL Webhook"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="text-[11px] text-emerald-900 space-y-0.5 pt-1">
                <p className="font-bold">Cara Aktivasi &amp; Perintah Chatbot WhatsApp:</p>
                <p>• Ketik <strong>/bot agronex</strong> — Wajib untuk mengaktifkan sesi Chatbot AI (30 menit)</p>
                <p>• Ketik <strong>LAPORAN</strong>, <strong>SENSOR</strong>, atau <strong>BIAYA</strong> — Data kebun real-time</p>
                <p>• Ketik <strong>pertanyaan bebas</strong> — Dijawab langsung oleh Asisten AI TERRA</p>
                <p>• Ketik <strong>/stop</strong> — Mengakhiri sesi bot agar chat biasa tidak dibalas</p>
              </div>

              {/* Tester Langsung Chatbot WhatsApp */}
              <div className="pt-2 border-t border-emerald-200/80 space-y-2">
                <p className="text-[11px] font-bold text-emerald-950">Uji Balas Chatbot WhatsApp Sekarang:</p>
                <div className="flex flex-wrap gap-1">
                  {QUICK_BOT_PROMPTS.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => setBotPrompt(item.value)}
                      className="px-2 py-0.5 rounded-md bg-white border border-emerald-200 text-[10px] font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={botPrompt}
                    onChange={(e) => setBotPrompt(e.target.value)}
                    placeholder="Mulai dengan /bot agronex lalu LAPORAN, SENSOR, atau tanya AI..."
                    className="flex-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  />
                  <button
                    type="button"
                    disabled={!botPrompt.trim() || simulateBotMutation.isPending}
                    onClick={() => simulateBotMutation.mutate()}
                    className="tap-scale px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    {simulateBotMutation.isPending ? 'Proses...' : 'Kirim'}
                  </button>
                </div>
                <label className="flex items-center gap-1.5 text-[11px] text-emerald-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={botDeliverReal}
                    onChange={(e) => setBotDeliverReal(e.target.checked)}
                    className="rounded border-emerald-400 text-emerald-600"
                  />
                  <span>Kirim balasan sungguhan ke WhatsApp (via Fonnte)</span>
                </label>
                {botReply && (
                  <div className="rounded-xl bg-white border border-emerald-200 p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                        Hasil Balasan Bot
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          (STATUS_BADGE[botReply.delivery_status] ?? {
                            style: 'bg-slate-100 text-slate-700 border-slate-200',
                          }).style
                        }`}
                      >
                        {(STATUS_BADGE[botReply.delivery_status] ?? { label: botReply.delivery_status }).label}
                      </span>
                    </div>
                    {botReply.reply ? (
                      <pre className="text-[11px] text-slate-800 whitespace-pre-wrap font-sans max-h-48 overflow-y-auto">
                        {botReply.reply}
                      </pre>
                    ) : (
                      <p className="text-[11px] text-amber-800">
                        {botReply.delivery_status === 'ignored_not_activated'
                          ? 'Pesan diabaikan karena sesi bot belum aktif. Kirim /bot agronex terlebih dahulu.'
                          : botReply.delivery_status === 'disabled_by_user'
                            ? 'Chatbot WhatsApp sedang dinonaktifkan pada pengaturan akun Anda.'
                            : 'Tidak ada balasan yang dikirim untuk pesan ini.'}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>

            {recentLogs.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-600">
                  Riwayat Notifikasi Terakhir ({recentLogs.length})
                </p>
                <div className="max-h-36 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                  {recentLogs.slice(0, 6).map((log) => {
                    const st = STATUS_BADGE[log.status] ?? {
                      label: log.status,
                      style: 'bg-slate-100 text-slate-700 border-slate-200',
                    };
                    const errDetail =
                      log.status === 'failed' && log.provider_response
                        ? String(
                            log.provider_response.error ??
                              log.provider_response.reason ??
                              log.provider_response.detail ??
                              '',
                          )
                        : '';
                    return (
                      <div key={log.id} className="px-3 py-2 space-y-0.5 text-[11px]">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <span className="font-bold uppercase text-slate-800">{log.channel}</span>
                            <span className="text-slate-500"> · {log.event_type} · {log.recipient}</span>
                          </div>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${st.style}`}>
                            {st.label}
                          </span>
                        </div>
                        {errDetail && <p className="text-[10px] text-rose-700 truncate" title={errDetail}>{errDetail}</p>}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* SECTION 3: PWA */}
      <section className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-3 shadow-2xs">
        <h2 className="font-bold text-slate-900 flex items-center gap-2">
          <Smartphone className="w-4 h-4 text-emerald-600" /> Aplikasi Web Progresif (PWA)
        </h2>
        <p className="text-sm text-slate-600">
          {isInstalled
            ? 'APP AGRONEX (Platform TERRA) sudah terpasang dan berjalan dalam mode aplikasi mandiri (standalone PWA).'
            : 'Pasang APP AGRONEX (Platform TERRA) di desktop atau ponsel Anda untuk akses cepat dan pencatatan lapangan tanpa internet.'}
        </p>
        {canInstall && (
          <button
            type="button"
            onClick={() => void promptInstall()}
            className="tap-scale inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Pasang APP AGRONEX (TERRA)
          </button>
        )}
        {isInstalled && (
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
            <CheckCircle2 className="w-4 h-4" /> Terpasang di perangkat ini
          </p>
        )}
      </section>

      <WhatsAppBotShowcaseSlide
        open={waSlideOpen}
        onClose={() => setWaSlideOpen(false)}
      />

      <NotificationDemoOverlay
        open={demoPreviewOpen}
        onClose={() => setDemoPreviewOpen(false)}
        reportPreview={notifQuery.data?.daily_report_preview}
        recipientEmail={auth?.user.email ?? 'dummy1@agronex.id'}
        recipientName={auth?.user.name ?? 'dummy1'}
      />
    </div>
  );
}
