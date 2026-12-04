import { useState, type FormEvent } from 'react';
import { CheckCircle2, Download, Smartphone, User } from 'lucide-react';
import { useAuth } from '@/app/AuthContext';
import { apiRequest, ApiError } from '@/services/apiClient';
import { usePwaInstall } from '@/hooks/usePwaInstall';

export function SettingsPage() {
  const { auth, refreshMe, logout } = useAuth();
  const { canInstall, isInstalled, promptInstall } = usePwaInstall();

  const [name, setName] = useState(auth?.user.name ?? '');
  const [phone, setPhone] = useState(auth?.user.phone ?? '');
  const [preferredLanguage, setPreferredLanguage] = useState(auth?.user.preferred_language ?? 'id');
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaved(false);
    setError(null);
    try {
      await apiRequest('/auth/profile', {
        method: 'PUT',
        body: { name, phone: phone || null, preferred_language: preferredLanguage },
      });
      await refreshMe();
      setSaved(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal memperbarui profil.');
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Pengaturan & Status PWA</h1>
        <p className="text-sm text-slate-600 mt-0.5">Kelola profil akun dan pemasangan Aplikasi Web Progresif (PWA).</p>
      </div>

      <form onSubmit={handleSave} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <h2 className="font-semibold text-slate-900 flex items-center gap-2">
          <User className="w-4 h-4 text-emerald-600" /> Profil Akun
        </h2>
        {error && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>
        )}
        {saved && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" /> Profil berhasil diperbarui.
          </div>
        )}
        <div>
          <label className="block text-xs font-medium text-slate-700">Nama Lengkap</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700">Nomor Telepon</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Bahasa Pilihan</label>
            <select
              value={preferredLanguage}
              onChange={(e) => setPreferredLanguage(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="id">Bahasa Indonesia</option>
              <option value="en">English</option>
            </select>
          </div>
        </div>
        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            onClick={() => void logout()}
            className="px-4 py-2 rounded-xl text-sm font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
          >
            Keluar Akun
          </button>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
          >
            Simpan Perubahan
          </button>
        </div>
      </form>

      <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
        <h2 className="font-semibold text-slate-900 flex items-center gap-2">
          <Smartphone className="w-4 h-4 text-emerald-600" /> Aplikasi Web Progresif (PWA)
        </h2>
        <p className="text-sm text-slate-600">
          {isInstalled
            ? 'AGRONEX sudah terpasang dan berjalan dalam mode aplikasi mandiri (standalone PWA).'
            : 'Pasang AGRONEX di desktop atau ponsel Anda untuk akses cepat dan pencatatan lapangan tanpa internet.'}
        </p>
        {canInstall && (
          <button
            type="button"
            onClick={() => void promptInstall()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Pasang Aplikasi AGRONEX
          </button>
        )}
      </section>
    </div>
  );
}
