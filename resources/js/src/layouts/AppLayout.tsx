import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bot,
  Building2,
  ChevronRight,
  CloudOff,
  Cpu,
  Download,
  Droplets,
  GraduationCap,
  LayoutDashboard,
  Leaf,
  LogOut,
  MapPin,
  Menu,
  RefreshCw,
  Settings,
  Sparkles,
  Sprout,
  UserCheck,
  Video,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '@/app/AuthContext';
import { useStayScreen } from '@/app/StayScreenContext';
import { useOfflineSync } from '@/offline/useOfflineSync';
import { usePwaInstall } from '@/hooks/usePwaInstall';
import { BrandLogo } from '@/components/BrandLogo';
import { BottomSheet } from '@/components/native/BottomSheet';

const desktopNavItems = [
  { to: '/', label: 'Dasbor', icon: LayoutDashboard, end: true },
  { to: '/monitoring', label: 'Sensor & IoT', icon: Cpu, end: false },
  { to: '/automation', label: 'Otomasi & Fertigasi', icon: Droplets, end: false },
  { to: '/recommendations', label: 'Rekomendasi ACRE', icon: Sparkles, end: false },
  { to: '/ai-assistant', label: 'Asisten AI & Kamera', icon: Bot, end: false },
  { to: '/mentoring', label: 'Pendampingan Ahli', icon: UserCheck, end: false },
  { to: '/academy', label: 'Edukasi & Seminar', icon: GraduationCap, end: false },
  { to: '/farms', label: 'Lahan & Plot', icon: MapPin, end: false },
  { to: '/crop-cycles', label: 'Siklus Tanam', icon: Sprout, end: false },
  { to: '/crops', label: 'Katalog Tanaman', icon: Leaf, end: false },
  { to: '/organizations', label: 'Organisasi', icon: Building2, end: false },
  { to: '/offline-queue', label: 'Antrean Offline', icon: CloudOff, end: false },
  { to: '/settings', label: 'Pengaturan', icon: Settings, end: false },
];

export function AppLayout() {
  const { auth, logout } = useAuth();
  const { enabled: stayEnabled, isStarting: stayStarting, startStayScreen, stopStayScreen } = useStayScreen();
  const { isOnline, isSyncing, pendingCount, syncNow } = useOfflineSync();
  const { canInstall, promptInstall } = usePwaInstall();
  const location = useLocation();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const navigateFromSheet = (to: string) => {
    setMenuOpen(false);
    navigate(to);
  };

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900 flex flex-col lg:flex-row">
      {/* Sidebar Desktop */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200/90">
        <div className="flex items-center gap-3 px-5 h-16 border-b border-slate-100">
          <BrandLogo size="md" />
          <div className="min-w-0">
            <p className="text-base font-bold tracking-tight text-slate-900 leading-tight">APP AGRONEX</p>
            <p className="text-[11px] font-semibold text-emerald-700">Platform TERRA</p>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {desktopNavItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `tap-scale flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium ${
                  isActive
                    ? 'bg-emerald-50 text-emerald-800 font-semibold border border-emerald-200/80 shadow-2xs'
                    : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                }`
              }
            >
              <span className="flex items-center gap-3">
                <Icon className="w-4 h-4" />
                {label}
              </span>
              {to === '/offline-queue' && pendingCount > 0 && (
                <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-amber-100 text-amber-800">
                  {pendingCount}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-100 space-y-3">
          {canInstall && (
            <button
              type="button"
              onClick={() => void promptInstall()}
              className="tap-scale w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 shadow-xs cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Pasang APP AGRONEX (TERRA)
            </button>
          )}

          <div className="flex items-center justify-between gap-2 px-2 py-1 rounded-xl bg-slate-50 border border-slate-200/70">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 truncate">{auth?.user.name}</p>
              <p className="text-[11px] text-slate-500 truncate">{auth?.user.email}</p>
            </div>
            <button
              type="button"
              onClick={() => void logout()}
              title="Keluar"
              className="p-2 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Area Konten Utama */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-dvh pb-24 lg:pb-0">
        {/* Frosted Native Top App Bar */}
        <header className="sticky top-0 z-20 pt-safe bg-white/88 backdrop-blur-xl border-b border-slate-200/80">
          <div className="h-14 lg:h-16 px-4 lg:px-8 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 lg:hidden min-w-0">
              <BrandLogo size="sm" />
              <div className="min-w-0 leading-tight">
                <p className="text-sm font-bold text-slate-900 truncate">APP AGRONEX</p>
                <p className="text-[10px] font-semibold text-emerald-700 truncate">
                  Platform TERRA{auth?.organizations[0] ? ` · ${auth.organizations[0].name}` : ''}
                </p>
              </div>
            </div>

            <div className="hidden lg:flex items-center gap-2.5 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-semibold border border-emerald-200">
                Platform TERRA · IoT, Otomasi &amp; AI
              </span>
              {auth?.organizations[0] && (
                <span className="font-medium text-slate-700">{auth.organizations[0].name}</span>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={stayStarting}
                onClick={() => (stayEnabled ? stopStayScreen() : void startStayScreen())}
                title={stayEnabled ? 'Matikan Mode Stay Screen' : 'Jalankan Mode Stay Screen (Demo Otomatis)'}
                className={`tap-scale inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[11px] font-bold border cursor-pointer transition-colors ${
                  stayEnabled
                    ? 'bg-slate-900 text-emerald-300 border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300 hover:text-emerald-700'
                }`}
              >
                <Video className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{stayEnabled ? 'Stay Screen Aktif' : 'Stay Screen'}</span>
              </button>

              {pendingCount > 0 && isOnline && (
                <button
                  type="button"
                  onClick={() => void syncNow()}
                  disabled={isSyncing}
                  className="tap-scale inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                  <span>{isSyncing ? 'Sinkron...' : `Sinkron (${pendingCount})`}</span>
                </button>
              )}

              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                  isOnline
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200/90'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                <span>{isOnline ? 'Online' : 'Offline'}</span>
              </span>
            </div>
          </div>
        </header>

        {!isOnline && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 lg:px-8 py-2 text-xs text-amber-900">
            <strong>Mode Offline Aktif:</strong> Data yang pernah dibuka tetap tersedia. Observasi dan aktivitas baru
            disimpan aman di perangkat dan otomatis disinkronkan saat koneksi kembali.
          </div>
        )}

        <main key={location.pathname} className="animate-page-in flex-1 px-4 py-4 sm:px-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>

      {/* Native Mobile Floating Frosted Bottom Tab Bar */}
      <nav
        aria-label="Navigasi Utama"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/92 backdrop-blur-xl border-t border-slate-200/80 shadow-[0_-4px_20px_rgba(15,23,42,0.06)] pb-safe"
      >
        <div className="grid grid-cols-5 h-16 px-1.5">
          {[
            { to: '/', label: 'Dasbor', icon: LayoutDashboard, end: true },
            { to: '/monitoring', label: 'Sensor', icon: Cpu, end: false },
            { to: '/ai-assistant', label: 'AI/Foto', icon: Bot, end: false },
            { to: '/recommendations', label: 'ACRE', icon: Sparkles, end: false },
          ].map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `tap-scale flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold relative ${
                  isActive ? 'text-emerald-700' : 'text-slate-500'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={`w-11 h-7 rounded-full flex items-center justify-center transition-colors ${
                      isActive ? 'bg-emerald-100/90 text-emerald-700' : ''
                    }`}
                  >
                    <Icon className="w-[19px] h-[19px]" />
                  </span>
                  <span>{label}</span>
                </>
              )}
            </NavLink>
          ))}

          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            className={`tap-scale flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold relative cursor-pointer ${
              ['/automation', '/mentoring', '/academy', '/farms', '/crop-cycles', '/crops', '/organizations', '/offline-queue', '/settings'].some(
                (p) => location.pathname.startsWith(p),
              )
                ? 'text-emerald-700'
                : 'text-slate-500'
            }`}
          >
            <span
              className={`w-11 h-7 rounded-full flex items-center justify-center ${
                ['/automation', '/mentoring', '/academy', '/farms', '/crop-cycles', '/crops', '/organizations', '/offline-queue', '/settings'].some(
                  (p) => location.pathname.startsWith(p),
                )
                  ? 'bg-emerald-100/90 text-emerald-700'
                  : ''
              }`}
            >
              <Menu className="w-[19px] h-[19px]" />
            </span>
            <span>Menu</span>
            {pendingCount > 0 && (
              <span className="absolute top-1 right-3 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-white text-[10px] font-bold flex items-center justify-center shadow-xs">
                {pendingCount}
              </span>
            )}
          </button>
        </div>
      </nav>

      {/* Native Mobile Menu Bottom Sheet */}
      <BottomSheet
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title="Menu Platform TERRA"
        subtitle={auth ? `${auth.user.name} · ${auth.user.email}` : undefined}
      >
        <div className="space-y-2">
          {[
            {
              to: '/automation',
              label: 'Otomasi Irigasi & Fertigasi',
              desc: 'Kontrol penyiraman otomatis, pompa pupuk & darurat',
              icon: Droplets,
              badge: 0,
            },
            {
              to: '/mentoring',
              label: 'Pendampingan & Konsultasi Ahli',
              desc: 'Pengajuan kunjungan lapangan & konsultasi online terjadwal otomatis',
              icon: UserCheck,
              badge: 0,
            },
            {
              to: '/academy',
              label: 'Edukasi, Seminar & Materi',
              desc: 'Daftar seminar, pelatihan praktik, dan baca modul pertanian',
              icon: GraduationCap,
              badge: 0,
            },
            {
              to: '/farms',
              label: 'Lahan & Plot',
              desc: 'Kelola kebun, plot, bedengan, dan anggota lahan',
              icon: MapPin,
              badge: 0,
            },
            {
              to: '/crop-cycles',
              label: 'Siklus Tanam & Observasi',
              desc: 'Pantau umur HST, fase pertumbuhan, dan foto harian',
              icon: Sprout,
              badge: 0,
            },
            {
              to: '/crops',
              label: 'Katalog Tanaman & Varietas',
              desc: 'Referensi komoditas, varietas, dan masa panen',
              icon: Leaf,
              badge: 0,
            },
            {
              to: '/organizations',
              label: 'Organisasi & Koperasi',
              desc: 'Kelola organisasi multi-tenant dan tim Anda',
              icon: Building2,
              badge: 0,
            },
            {
              to: '/offline-queue',
              label: 'Antrean Sinkronisasi Offline',
              desc: 'Kelola catatan lapangan yang disimpan saat tanpa sinyal',
              icon: CloudOff,
              badge: pendingCount,
            },
            {
              to: '/settings',
              label: 'Pengaturan Profil & PWA',
              desc: 'Ubah data profil, bahasa, dan status pemasangan',
              icon: Settings,
              badge: 0,
            },
          ].map(({ to, label, desc, icon: Icon, badge }) => (
            <button
              key={to}
              type="button"
              onClick={() => navigateFromSheet(to)}
              className="tap-scale w-full flex items-center justify-between gap-3 p-3.5 rounded-2xl border border-slate-200 bg-white hover:border-emerald-300 text-left cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900">{label}</p>
                  <p className="text-xs text-slate-500 truncate">{desc}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {badge > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">
                    {badge}
                  </span>
                )}
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </div>
            </button>
          ))}

          {canInstall && (
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                void promptInstall();
              }}
              className="tap-scale w-full flex items-center justify-center gap-2 p-3.5 rounded-2xl bg-emerald-600 text-white text-sm font-semibold shadow-xs cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Pasang APP AGRONEX ke Layar Utama
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              void logout();
            }}
            className="tap-scale w-full flex items-center justify-center gap-2 p-3.5 rounded-2xl bg-red-50 text-red-700 border border-red-200 text-sm font-semibold cursor-pointer mt-3"
          >
            <LogOut className="w-4 h-4" />
            Keluar Akun
          </button>
        </div>
      </BottomSheet>
    </div>
  );
}
