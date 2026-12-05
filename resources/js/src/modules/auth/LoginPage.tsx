import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, Video } from 'lucide-react';
import { useAuth } from '@/app/AuthContext';
import { useStayScreen } from '@/app/StayScreenContext';
import { ApiError } from '@/services/apiClient';
import { BrandLogo } from '@/components/BrandLogo';
import { GoogleSignInButton } from './GoogleSignInButton';

export function LoginPage() {
  const { login } = useAuth();
  const { startStayScreen, isStarting } = useStayScreen();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialGoogleError = searchParams.get('google_error');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(initialGoogleError);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email, password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Tidak dapat masuk saat ini. Periksa koneksi internet Anda.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 relative">
      {/* Tombol Bypass Ikon Video — Mode Stay Screen Publik */}
      <button
        type="button"
        disabled={isStarting}
        onClick={() => void startStayScreen()}
        title="Mode Stay Screen Publik (Demo Otomatis Tanpa Login)"
        className="tap-scale fixed top-4 right-4 z-30 inline-flex items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-slate-900 text-white hover:bg-emerald-700 shadow-lg border border-white/15 text-xs font-bold cursor-pointer disabled:opacity-60 transition-colors"
      >
        <span className="w-7 h-7 rounded-xl bg-emerald-500/25 text-emerald-300 flex items-center justify-center">
          <Video className="w-4 h-4" />
        </span>
        <span className="hidden sm:inline">{isStarting ? 'Membuka Demo...' : 'Stay Screen Demo'}</span>
      </button>

      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <BrandLogo size="lg" className="mx-auto" />
        <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">Masuk ke APP AGRONEX</h1>
        <p className="mt-1 text-sm text-slate-600">
          Platform <span className="font-semibold text-emerald-700">TERRA</span> · Intelijen Keputusan Pertanian
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-6 shadow-xs border border-slate-200 rounded-2xl">
          {error && (
            <div className="mb-5 flex items-start gap-2.5 p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-slate-700">
                Alamat Email
              </label>
              <input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="demo@agronex.id"
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-slate-700">
                Kata Sandi
              </label>
              <input
                id="password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full mt-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:ring-offset-2 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting ? 'Sedang masuk...' : 'Masuk'}
            </button>
          </form>

          <GoogleSignInButton label="Masuk dengan Google" />

          <p className="mt-6 text-center text-sm text-slate-600">
            Belum memiliki akun Platform TERRA?{' '}
            <Link to="/register" className="font-semibold text-emerald-700 hover:text-emerald-800">
              Daftar ruang kerja baru
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
