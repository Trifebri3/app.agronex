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
  Star,
  UserCheck,
  Video,
  Volume2,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import { useAuth } from '@/app/AuthContext';
import { useAccessibility } from '@/app/AccessibilityContext';
import { useStayScreen } from '@/app/StayScreenContext';
import { useOfflineSync } from '@/offline/useOfflineSync';
import { usePwaInstall } from '@/hooks/usePwaInstall';
import { BrandLogo } from '@/components/BrandLogo';
import { BottomSheet } from '@/components/native/BottomSheet';

const navGroups = [
  {
    title: 'Operasional Harian',
    items: [
      { to: '/', label: 'Beranda Kebun', icon: LayoutDashboard, end: true },
      { to: '/monitoring', label: 'Sensor & IoT', icon: Cpu, end: false },
      { to: '/automation', label: 'Siram & Pupuk Otomatis', icon: Droplets, end: false },
      { to: '/ai-assistant', label: 'Tanya AI & Foto Daun', icon: Bot, end: false },
      { to: '/recommendations', label: 'Analisa Lengkap (ACRE)', icon: Sparkles, end: false },
    ],
  },
  {
    title: 'Lahan & Pendampingan',
    items: [
      { to: '/farms', label: 'Lahan & Peta Blok', icon: MapPin, end: false },
      { to: '/crop-cycles', label: 'Catatan Tanam', icon: Sprout, end: false },
      { to: '/mentoring', label: 'Konsultasi Ahli', icon: UserCheck, end: false },
      { to: '/academy', label: 'Belajar & Seminar', icon: GraduationCap, end: false },
    ],
  },
  {
    title: 'Data & Pengaturan',
    items: [
      { to: '/crops', label: 'Jenis Tanaman', icon: Leaf, end: false },
      { to: '/organizations', label: 'Kelompok & Tim', icon: Building2, end: false },
      { to: '/offline-queue', label: 'Antrean Offline', icon: CloudOff, end: false },
      { to: '/settings', label: 'Pengaturan', icon: Settings, end: false },
    ],
  },
];

const ipadRailItems = [
  { to: '/', label: 'Beranda', icon: LayoutDashboard, end: true },
  { to: '/monitoring', label: 'Sensor', icon: Cpu, end: false },
  { to: '/automation', label: 'Otomasi', icon: Droplets, end: false },
  { to: '/ai-assistant', label: 'Tanya AI', icon: Bot, end: false },
  { to: '/recommendations', label: 'ACRE', icon: Sparkles, end: false },
  { to: '/farms', label: 'Lahan', icon: MapPin, end: false },
  { to: '/crop-cycles', label: 'Tanam', icon: Sprout, end: false },
];

function getPageTitle(pathname: string): { title: string; subtitle: string } {
  if (pathname.startsWith('/field-decision')) {
    return { title: 'Panduan & Keputusan', subtitle: 'Menu Utama · Pupuk, Lahan & Alat Portable' };
  }
  if (pathname.startsWith('/monitoring')) {
    return { title: 'Sensor & IoT', subtitle: 'Pemantauan langsung kondisi tanah, air & udara' };
  }
  if (pathname.startsWith('/automation')) {
    return { title: 'Siram & Pupuk Otomatis', subtitle: 'Jadwal & kontrol penyiraman kebun' };
  }
  if (pathname.startsWith('/recommendations')) {
    return { title: 'Analisa Lengkap (ACRE)', subtitle: 'Rekomendasi menyeluruh lintas lahan' };
  }
  if (pathname.startsWith('/ai-assistant')) {
    return { title: 'Tanya AI & Foto Daun', subtitle: 'Asisten agronomi & cek gejala tanaman' };
  }
  if (pathname.startsWith('/mentoring')) {
    return { title: 'Konsultasi Ahli', subtitle: 'Jadwal pendampingan tim agronomis' };
  }
  if (pathname.startsWith('/academy')) {
    return { title: 'Belajar & Seminar', subtitle: 'Materi budidaya & pelatihan lapangan' };
  }
  if (pathname.startsWith('/farms')) {
    return { title: 'Lahan & Peta Blok', subtitle: 'Kelola peta kebun, blok & keuangan' };
  }
  if (pathname.startsWith('/crop-cycles')) {
    return { title: 'Catatan Tanam', subtitle: 'Umur tanam, perkembangan & foto harian' };
  }
  if (pathname.startsWith('/crops')) {
    return { title: 'Jenis Tanaman', subtitle: 'Katalog komoditas & varietas' };
  }
  if (pathname.startsWith('/organizations')) {
    return { title: 'Kelompok & Tim', subtitle: 'Pengelolaan organisasi & anggota kebun' };
  }
  if (pathname.startsWith('/offline-queue')) {
    return { title: 'Antrean Offline', subtitle: 'Catatan lapangan menunggu sinyal' };
  }
  if (pathname.startsWith('/settings')) {
    return { title: 'Pengaturan', subtitle: 'Profil, notifikasi WhatsApp, Email & aplikasi' };
  }
  return { title: 'Beranda Kebun', subtitle: 'Ringkasan kondisi kebun Anda hari ini' };
}

export function AppLayout() {
  const { auth, logout } = useAuth();
  const { isSpeaking, prefs: a11yPrefs, openPanel: openA11yPanel } = useAccessibility();
  const { enabled: stayEnabled, isStarting: stayStarting, startStayScreen, stopStayScreen } = useStayScreen();
  const { isOnline, isSyncing, pendingCount, syncNow } = useOfflineSync();
  const { canInstall, promptInstall } = usePwaInstall();
  const location = useLocation();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const isDecisionRoute = location.pathname.startsWith('/field-decision');
  const pageMeta = getPageTitle(location.pathname);

  const navigateFromSheet = (to: string) => {
    setMenuOpen(false);
    navigate(to);
  };

  return (
    <div className="min-h-dvh bg-[#f3f4f2] text-slate-900 flex flex-col md:flex-row">
      {/* WCAG 2.4.1 Skip to Main Content */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:px-4 focus:py-2.5 focus:rounded-xl focus:bg-[#14532d] focus:text-white focus:text-sm focus:font-bold focus:shadow-lg"
      >
        Langsung ke konten utama
      </a>

      {/* ==================== KHUSUS IPAD PORTRAIT (768px - 1023px): NATIVE IPADOS NAVIGATION RAIL ==================== */}
      <aside
        aria-label="Navigasi iPad"
        className="hidden md:flex lg:hidden md:flex-col md:w-[92px] md:fixed md:inset-y-0 z-30 bg-white border-r border-slate-200 items-center py-3 px-2 select-none"
      >
        <div className="mb-3 flex flex-col items-center">
          <BrandLogo size="md" />
          <span className="text-[10px] font-extrabold text-[#166534] mt-1 tracking-tight">TERRA</span>
        </div>

        {/* Tombol Menu Utama Solid di Rail iPad */}
        <NavLink
          to="/field-decision"
          className={({ isActive }) =>
            `tap-scale w-full rounded-2xl py-2.5 px-1.5 flex flex-col items-center justify-center gap-1 mb-3 transition-all ${
              isActive
                ? 'bg-[#14532d] text-white ring-2 ring-[#86a892]'
                : 'bg-[#166534] text-white hover:bg-[#14532d]'
            }`
          }
        >
          <Zap className="w-5 h-5 text-white" />
          <span className="text-[10px] font-extrabold leading-tight text-center">Keputusan</span>
          <span className="px-1.5 py-0.2 rounded bg-white text-[#14532d] text-[8px] font-extrabold uppercase">
            Utama
          </span>
        </NavLink>

        <nav aria-label="Menu utama iPad" className="flex-1 w-full space-y-1 overflow-y-auto no-scrollbar">
          {ipadRailItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `tap-scale w-full min-h-[54px] rounded-2xl flex flex-col items-center justify-center gap-1 px-1 py-1.5 transition-colors ${
                  isActive
                    ? 'bg-[#e8f0eb] text-[#14532d] font-extrabold border border-[#c3d6ca]'
                    : 'text-slate-600 font-semibold hover:bg-slate-100 hover:text-slate-900'
                }`
              }
            >
              <Icon className="w-5 h-5 shrink-0" />
              <span className="text-[10px] leading-tight truncate max-w-full">{label}</span>
            </NavLink>
          ))}
        </nav>

        {/* Tombol Menu Lainnya & Keluar di Bawah Rail iPad */}
        <div className="pt-2 border-t border-slate-200 w-full space-y-1.5">
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Menu lainnya"
            className="tap-scale w-full min-h-[50px] rounded-2xl flex flex-col items-center justify-center gap-1 text-slate-700 hover:bg-slate-100 cursor-pointer relative"
          >
            <Menu className="w-5 h-5" />
            <span className="text-[10px] font-bold">Lainnya</span>
            {pendingCount > 0 && (
              <span className="absolute top-1 right-2 min-w-[16px] h-4 px-1 rounded-full bg-[#b45309] text-white text-[9px] font-extrabold flex items-center justify-center">
                {pendingCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => void logout()}
            aria-label="Keluar akun"
            title="Keluar akun"
            className="tap-scale w-full min-h-[44px] rounded-xl flex items-center justify-center text-slate-600 hover:text-red-700 hover:bg-red-50 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* ==================== IPAD LANDSCAPE (1024px+) & DESKTOP: FULL SIDEBAR ==================== */}
      <aside
        aria-label="Navigasi samping"
        className="hidden lg:flex lg:flex-col lg:w-[256px] xl:w-[272px] lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 select-none"
      >
        {/* Brand Header */}
        <div className="flex items-center gap-3 px-5 h-16 border-b border-slate-200/80 shrink-0">
          <BrandLogo size="md" />
          <div className="min-w-0">
            <p className="text-base font-extrabold tracking-tight text-slate-900 leading-tight">APP AGRONEX</p>
            <p className="text-[11px] font-bold text-[#166534]">Platform TERRA</p>
          </div>
        </div>

        {/* MENU PALING UTAMA — WARNA SOLID & PADAT */}
        <div className="px-3.5 pt-4 pb-2 shrink-0">
          <NavLink
            to="/field-decision"
            className={({ isActive }) =>
              `tap-scale group block rounded-2xl p-3.5 transition-all ${
                isActive
                  ? 'bg-[#14532d] text-white shadow-sm ring-2 ring-slate-900/20'
                  : 'bg-[#166534] text-white hover:bg-[#14532d] shadow-xs'
              }`
            }
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-md bg-white text-[#14532d]">
                <Star className="w-3 h-3 fill-[#14532d]" /> MENU UTAMA
              </span>
              <ChevronRight className="w-4 h-4 text-green-100 group-hover:translate-x-0.5 transition-transform" />
            </div>
            <div className="mt-2.5 flex items-center gap-3">
              <span className="w-10 h-10 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
                <Zap className="w-5 h-5 text-white" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-extrabold leading-tight truncate">Keputusan Cepat</p>
                <p className="text-[11px] text-green-100 leading-snug truncate mt-0.5">
                  Pupuk, Lahan &amp; Alat Portable
                </p>
              </div>
            </div>
          </NavLink>
        </div>

        {/* Grouped Navigation Links */}
        <nav aria-label="Menu navigasi" className="flex-1 px-3.5 py-2 space-y-4 overflow-y-auto overscroll-contain">
          {navGroups.map((group) => (
            <div key={group.title} className="space-y-1">
              <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-500">{group.title}</p>
              {group.items.map(({ to, label, icon: Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  className={({ isActive }) =>
                    `tap-scale min-h-[44px] flex items-center justify-between px-3.5 py-2 rounded-xl text-sm transition-colors ${
                      isActive
                        ? 'bg-[#e8f0eb] text-[#14532d] font-bold border border-[#c3d6ca]'
                        : 'text-slate-700 font-medium hover:bg-slate-100 hover:text-slate-950'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span className="flex items-center gap-3 min-w-0">
                        <Icon className={`w-[18px] h-[18px] shrink-0 ${isActive ? 'text-[#166534]' : 'text-slate-500'}`} />
                        <span className="truncate">{label}</span>
                      </span>
                      {to === '/offline-queue' && pendingCount > 0 && (
                        <span className="px-2 py-0.5 text-xs font-extrabold rounded-full bg-[#fef3c7] text-[#78350f]">
                          {pendingCount}
                        </span>
                      )}
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        {/* User Profile & PWA Footer */}
        <div className="p-3.5 border-t border-slate-200/80 space-y-2.5 shrink-0">
          {canInstall && (
            <button
              type="button"
              onClick={() => void promptInstall()}
              className="tap-scale touch-target w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-bold bg-[#166534] text-white hover:bg-[#14532d] cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Pasang Aplikasi ke Perangkat
            </button>
          )}

          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-slate-50 border border-slate-200/80">
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 truncate">{auth?.user.name}</p>
              <p className="text-xs text-slate-600 truncate">{auth?.user.email}</p>
            </div>
            <button
              type="button"
              onClick={() => void logout()}
              aria-label="Keluar akun"
              title="Keluar akun"
              className="w-10 h-10 rounded-xl text-slate-600 hover:text-red-700 hover:bg-red-50 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* ==================== AREA KONTEN UTAMA (RESPONSIVE HP · IPAD · DESKTOP) ==================== */}
      <div className="flex-1 md:pl-[92px] lg:pl-[256px] xl:pl-[272px] flex flex-col min-h-dvh pb-[calc(5.25rem+env(safe-area-inset-bottom))] md:pb-0">
        {/* Native Frosted Top Navigation Bar */}
        <header className="sticky top-0 z-20 pt-safe bg-white/94 backdrop-blur-xl border-b border-slate-200/90">
          <div className="h-[60px] md:h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3 max-w-7xl w-full mx-auto">
            {/* HP (< md): Logo + Judul Layar Aktif */}
            <div className="flex items-center gap-2.5 md:hidden min-w-0">
              <BrandLogo size="sm" />
              <div className="min-w-0 leading-tight">
                <p className="text-[15px] font-extrabold text-slate-900 truncate">{pageMeta.title}</p>
                <p className="text-[11px] font-semibold text-[#166534] truncate">
                  {auth?.organizations[0]?.name ?? 'APP AGRONEX'}
                </p>
              </div>
            </div>

            {/* iPad & Desktop (md+): Judul Layar Aktif + Subjudul Konteks */}
            <div className="hidden md:flex items-center gap-3 min-w-0">
              <div className="min-w-0 leading-tight">
                <p className="text-base lg:text-[17px] font-extrabold text-slate-900 truncate">{pageMeta.title}</p>
                <p className="text-xs text-slate-600 truncate">
                  {pageMeta.subtitle}
                  {auth?.organizations[0] ? ` · ${auth.organizations[0].name}` : ''}
                </p>
              </div>
            </div>

            {/* Right Status & Quick Actions */}
            <div className="flex items-center gap-2 shrink-0">
              {!isDecisionRoute && (
                <button
                  type="button"
                  onClick={() => navigate('/field-decision')}
                  className="tap-scale hidden md:inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl text-xs font-extrabold bg-[#166534] hover:bg-[#14532d] text-white cursor-pointer"
                >
                  <Zap className="w-3.5 h-3.5 text-white" />
                  Keputusan Cepat
                </button>
              )}

              <button
                type="button"
                onClick={openA11yPanel}
                aria-label="Buka pengaturan Aksesibilitas dan Suara"
                title="Aksesibilitas: Suara Pembaca, Ukuran Huruf & Kontras Tinggi"
                className={`tap-scale inline-flex items-center justify-center gap-1.5 min-w-[42px] h-10 px-3 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                  isSpeaking || a11yPrefs.autoSpeak || a11yPrefs.highContrast || a11yPrefs.fontScale !== 'normal'
                    ? 'bg-[#166534] text-white border-[#166534]'
                    : 'bg-white text-slate-800 border-slate-300 hover:border-[#166534] hover:text-[#14532d]'
                }`}
              >
                <Volume2 className="w-4 h-4" />
                <span className="hidden sm:inline">Suara</span>
              </button>

              <button
                type="button"
                disabled={stayStarting}
                onClick={() => (stayEnabled ? stopStayScreen() : void startStayScreen())}
                aria-label={stayEnabled ? 'Matikan Mode Stay Screen' : 'Jalankan Mode Stay Screen'}
                title={stayEnabled ? 'Matikan Mode Stay Screen' : 'Jalankan Mode Stay Screen (Demo Otomatis)'}
                className={`tap-scale inline-flex items-center justify-center gap-1.5 min-w-[42px] h-10 px-3 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                  stayEnabled
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-800 border-slate-300 hover:border-slate-500'
                }`}
              >
                <Video className="w-4 h-4" />
                <span className="hidden sm:inline">{stayEnabled ? 'Stay Aktif' : 'Demo'}</span>
              </button>

              {pendingCount > 0 && isOnline && (
                <button
                  type="button"
                  onClick={() => void syncNow()}
                  disabled={isSyncing}
                  className="tap-scale inline-flex items-center gap-1.5 h-10 px-3 rounded-xl text-xs font-bold bg-[#fef3c7] text-[#78350f] border border-[#d97706] hover:bg-[#fde68a] disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                  <span>{isSyncing ? 'Sinkron...' : `Sinkron (${pendingCount})`}</span>
                </button>
              )}

              <span
                role="status"
                aria-live="polite"
                className={`inline-flex items-center gap-1.5 h-10 px-3 rounded-xl text-xs font-bold border ${
                  isOnline
                    ? 'bg-[#e8f0eb] text-[#14532d] border-[#c3d6ca]'
                    : 'bg-[#fef3c7] text-[#78350f] border-[#d97706]'
                }`}
              >
                {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">{isOnline ? 'Online' : 'Offline'}</span>
              </span>
            </div>
          </div>
        </header>

        {!isOnline && (
          <div
            role="alert"
            className="bg-[#fef3c7] border-b border-[#d97706] px-4 sm:px-6 lg:px-8 py-2.5 text-xs sm:text-sm text-[#78350f] font-medium"
          >
            <strong>Mode Tanpa Sinyal (Offline):</strong> Data yang pernah dibuka tetap bisa dibaca, dan catatan baru
            otomatis terkirim saat internet kembali.
          </div>
        )}

        <main
          id="main-content"
          key={location.pathname}
          className="animate-page-in flex-1 px-4 py-4 sm:px-6 sm:py-5 md:px-6 md:py-6 lg:px-8 lg:py-7 max-w-6xl w-full mx-auto"
        >
          <Outlet />
        </main>
      </div>

      {/* ==================== KHUSUS HP (< 768px): NATIVE MOBILE BOTTOM TAB BAR ==================== */}
      <nav
        aria-label="Navigasi Utama Mobile"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/96 backdrop-blur-xl border-t border-slate-200 shadow-[0_-6px_24px_rgba(15,23,42,0.08)] pb-safe select-none"
      >
        <div className="grid grid-cols-5 h-[66px] px-1.5 items-center max-w-lg mx-auto">
          {[
            { to: '/', label: 'Beranda', icon: LayoutDashboard, end: true },
            { to: '/monitoring', label: 'Sensor', icon: Cpu, end: false },
          ].map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `tap-scale flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-[11px] font-bold relative ${
                  isActive ? 'text-[#14532d]' : 'text-slate-600'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={`w-12 h-7 rounded-full flex items-center justify-center transition-colors ${
                      isActive ? 'bg-[#e8f0eb] text-[#14532d]' : ''
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </span>
                  <span>{label}</span>
                </>
              )}
            </NavLink>
          ))}

          {/* TOMBOL TENGAH MENONJOL: MENU PALING UTAMA (SOLID) */}
          <NavLink
            to="/field-decision"
            className="tap-scale flex flex-col items-center justify-center -mt-5 relative"
          >
            {({ isActive }) => (
              <>
                <span
                  className={`w-[54px] h-[54px] rounded-[18px] flex items-center justify-center shadow-md transition-transform ${
                    isActive
                      ? 'bg-[#14532d] text-white ring-4 ring-[#c3d6ca] scale-105'
                      : 'bg-[#166534] text-white ring-4 ring-white'
                  }`}
                >
                  <Zap className="w-6 h-6 text-white" />
                </span>
                <span
                  className={`text-[11px] font-extrabold mt-0.5 ${
                    isActive ? 'text-[#14532d]' : 'text-[#166534]'
                  }`}
                >
                  Keputusan
                </span>
              </>
            )}
          </NavLink>

          <NavLink
            to="/ai-assistant"
            className={({ isActive }) =>
              `tap-scale flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-[11px] font-bold relative ${
                isActive ? 'text-[#14532d]' : 'text-slate-600'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={`w-12 h-7 rounded-full flex items-center justify-center transition-colors ${
                    isActive ? 'bg-[#e8f0eb] text-[#14532d]' : ''
                  }`}
                >
                  <Bot className="w-5 h-5" />
                </span>
                <span>Tanya AI</span>
              </>
            )}
          </NavLink>

          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Buka semua menu"
            className={`tap-scale flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-[11px] font-bold relative cursor-pointer ${
              ['/recommendations', '/automation', '/mentoring', '/academy', '/farms', '/crop-cycles', '/crops', '/organizations', '/offline-queue', '/settings'].some(
                (p) => location.pathname.startsWith(p),
              )
                ? 'text-[#14532d]'
                : 'text-slate-600'
            }`}
          >
            <span
              className={`w-12 h-7 rounded-full flex items-center justify-center ${
                ['/recommendations', '/automation', '/mentoring', '/academy', '/farms', '/crop-cycles', '/crops', '/organizations', '/offline-queue', '/settings'].some(
                  (p) => location.pathname.startsWith(p),
                )
                  ? 'bg-[#e8f0eb] text-[#14532d]'
                  : ''
              }`}
            >
              <Menu className="w-5 h-5" />
            </span>
            <span>Menu</span>
            {pendingCount > 0 && (
              <span className="absolute top-0.5 right-2.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#b45309] text-white text-[10px] font-extrabold flex items-center justify-center">
                {pendingCount}
              </span>
            )}
          </button>
        </div>
      </nav>

      {/* Native Menu Sheet (HP & Tombol "Lainnya" di Rail iPad) */}
      <BottomSheet
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title="Semua Menu Kebun"
        subtitle={auth ? `${auth.user.name} · ${auth.user.email}` : undefined}
      >
        <div className="space-y-2.5">
          {/* Kartu Menu Utama Menonjol di Sheet */}
          <button
            type="button"
            onClick={() => navigateFromSheet('/field-decision')}
            className="tap-scale w-full flex items-center justify-between gap-3 p-4 rounded-2xl bg-[#166534] hover:bg-[#14532d] text-white shadow-xs text-left cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
                <Zap className="w-6 h-6 text-white" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded-md bg-white text-[#14532d] text-[10px] font-extrabold uppercase">
                    Utama
                  </span>
                  <p className="text-sm font-extrabold truncate">Panduan &amp; Keputusan Cepat</p>
                </div>
                <p className="text-xs text-green-100 truncate mt-0.5">
                  Takaran pupuk, organik, regeneratif &amp; cek 25 titik alat portable
                </p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-green-100 shrink-0" />
          </button>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {[
              {
                to: '/recommendations',
                label: 'Analisa Lengkap (ACRE)',
                desc: 'Rekomendasi menyeluruh lintas kebun',
                icon: Sparkles,
                badge: 0,
              },
              {
                to: '/automation',
                label: 'Siram & Pupuk Otomatis',
                desc: 'Jadwal penyiraman & pompa pupuk',
                icon: Droplets,
                badge: 0,
              },
              {
                to: '/mentoring',
                label: 'Konsultasi Tim Ahli',
                desc: 'Kunjungan kebun & jadwal online',
                icon: UserCheck,
                badge: 0,
              },
              {
                to: '/academy',
                label: 'Belajar & Seminar',
                desc: 'Pelatihan lapangan & panduan',
                icon: GraduationCap,
                badge: 0,
              },
              {
                to: '/farms',
                label: 'Lahan, Peta & Biaya',
                desc: 'Peta blok & pengeluaran kebun',
                icon: MapPin,
                badge: 0,
              },
              {
                to: '/crop-cycles',
                label: 'Catatan Tanam',
                desc: 'Umur tanam & foto harian',
                icon: Sprout,
                badge: 0,
              },
              {
                to: '/crops',
                label: 'Jenis Tanaman',
                desc: 'Komoditas & varietas panen',
                icon: Leaf,
                badge: 0,
              },
              {
                to: '/organizations',
                label: 'Kelompok & Tim',
                desc: 'Anggota kebun & hak akses',
                icon: Building2,
                badge: 0,
              },
              {
                to: '/offline-queue',
                label: 'Antrean Offline',
                desc: 'Catatan tanpa sinyal',
                icon: CloudOff,
                badge: pendingCount,
              },
              {
                to: '/settings',
                label: 'Pengaturan & WA',
                desc: 'Profil, WA, email & aplikasi',
                icon: Settings,
                badge: 0,
              },
            ].map(({ to, label, desc, icon: Icon, badge }) => (
              <button
                key={to}
                type="button"
                onClick={() => navigateFromSheet(to)}
                className="tap-scale w-full min-h-[60px] flex items-center justify-between gap-2.5 p-3.5 rounded-2xl border border-slate-200 bg-white hover:border-[#166534] text-left cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#e8f0eb] text-[#166534] flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 truncate">{label}</p>
                    <p className="text-xs text-slate-600 truncate">{desc}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {badge > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-[#fef3c7] text-[#78350f] text-xs font-extrabold">
                      {badge}
                    </span>
                  )}
                  <ChevronRight className="w-4 h-4 text-slate-500" />
                </div>
              </button>
            ))}
          </div>

          {canInstall && (
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                void promptInstall();
              }}
              className="tap-scale touch-target w-full flex items-center justify-center gap-2 p-3.5 rounded-2xl bg-[#166534] text-white text-sm font-bold cursor-pointer"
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
            className="tap-scale touch-target w-full flex items-center justify-center gap-2 p-3.5 rounded-2xl bg-[#fee2e2] text-[#991b1b] border border-[#dc2626] text-sm font-bold cursor-pointer mt-2"
          >
            <LogOut className="w-4 h-4" />
            Keluar Akun
          </button>
        </div>
      </BottomSheet>
    </div>
  );
}
