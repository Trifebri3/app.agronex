import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/AuthContext';
import { setStoredToken } from '@/services/apiClient';
import { BrandLogo } from '@/components/BrandLogo';

export function GoogleCallbackPage() {
  const { refreshMe } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    const hash = window.location.hash.replace(/^#/, '');
    const params = new URLSearchParams(hash);
    const token = params.get('token');

    if (!token) {
      navigate('/login?google_error=' + encodeURIComponent('Token autentikasi Google tidak ditemukan.'), {
        replace: true,
      });
      return;
    }

    setStoredToken(token);
    window.history.replaceState(null, '', '/auth/google/callback');

    void refreshMe()
      .then(() => {
        navigate('/', { replace: true });
      })
      .catch(() => {
        setStoredToken(null);
        navigate('/login?google_error=' + encodeURIComponent('Gagal memuat sesi pengguna Google. Silakan coba lagi.'), {
          replace: true,
        });
      });
  }, [navigate, refreshMe]);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-center">
      <BrandLogo size="lg" className="animate-pulse" />
      <p className="mt-4 text-sm font-semibold text-slate-900">Menyelesaikan proses masuk dengan Google...</p>
      <p className="mt-1 text-xs text-slate-500">Mohon tunggu sebentar, sedang memuat ruang kerja Platform TERRA (APP AGRONEX) Anda.</p>
    </div>
  );
}
