import { NavLink, Outlet } from 'react-router-dom';
import {
  Building2,
  CloudOff,
  Download,
  LayoutDashboard,
  Leaf,
  LogOut,
  MapPin,
  RefreshCw,
  Settings,
  Sprout,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '@/app/AuthContext';
import { useOfflineSync } from '@/offline/useOfflineSync';
import { usePwaInstall } from '@/hooks/usePwaInstall';

const navItems = [
  { to: '/', label: 'Dasbor', icon: LayoutDashboard, end: true },
  { to: '/farms', label: 'Lahan & Plot', icon: MapPin, end: false },
  { to: '/crop-cycles', label: 'Siklus Tanam', icon: Sprout, end: false },
  { to: '/crops', label: 'Katalog Tanaman', icon: Leaf, end: false },
  { to: '/organizations', label: 'Organisasi', icon: Building2, end: false },
  { to: '/offline-queue', label: 'Antrean Offline', icon: CloudOff, end: false },
  { to: '/settings', label: 'Pengaturan', icon: Settings, end: false },
];

export function AppLayout() {
  const { auth, logout } = useAuth();
  const { isOnline, isSyncing, pendingCount, syncNow } = useOfflineSync();
  const { canInstall, promptInstall } = usePwaInstall();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col lg:flex-row">
      {/* Sidebar Desktop */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200">
        <div className="flex items-center gap-3 px-6 h-16 border-b border-slate-200">
          <div className="w-9 h-9 rounded-xl bg-emerald-600 flex items-center justify-center shadow-xs">
            <Sprout className="w-5 h-5 text-white" />
          </div>
          <div>
            <p className="text-base font-bold tracking-tight text-slate-900">AGRONEX</p>
            <p className="text-[11px] font-medium text-emerald-700">Intelijen Pertanian</p>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/70'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`
              }
            >
              <span className="flex items-center gap-3">
                <Icon className="w-4 h-4" />
                {label}
              </span>
              {to === '/offline-queue' && pendingCount > 0 && (
                <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-amber-100 text-amber-800">
                  {pendingCount}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3">
          {canInstall && (
            <button
              type="button"
              onClick={() => void promptInstall()}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Pasang Aplikasi AGRONEX
            </button>
          )}

          <div className="flex items-center justify-between gap-2 px-2">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 truncate">{auth?.user.name}</p>
              <p className="text-xs text-slate-500 truncate">{auth?.user.email}</p>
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
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen pb-16 lg:pb-0">
        {/* Header Atas */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200 h-16 px-4 lg:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 lg:hidden">
            <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center">
              <Sprout className="w-4 h-4 text-white" />
            </div>
            <span className="font-bold text-slate-900">AGRONEX</span>
          </div>

          <div className="hidden lg:flex items-center gap-2 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-medium border border-emerald-200">
              Fase 1 · Platform Inti
            </span>
            {auth?.organizations[0] && (
              <span className="font-medium text-slate-700">{auth.organizations[0].name}</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {pendingCount > 0 && isOnline && (
              <button
                type="button"
                onClick={() => void syncNow()}
                disabled={isSyncing}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                {isSyncing ? 'Menyinkronkan...' : `Sinkronkan (${pendingCount})`}
              </button>
            )}

            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${
                isOnline
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              {isOnline ? 'Online' : 'Mode Offline'}
            </span>

            {canInstall && (
              <button
                type="button"
                onClick={() => void promptInstall()}
                className="lg:hidden inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white"
              >
                <Download className="w-3.5 h-3.5" />
                Pasang
              </button>
            )}
          </div>
        </header>

        {!isOnline && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 lg:px-8 py-2 text-xs text-amber-900">
            Mode offline aktif. Data lahan yang pernah dibuka tetap dapat dilihat; observasi tanaman dan
            aktivitas lapangan baru akan disimpan aman di perangkat dan otomatis disinkronkan saat koneksi kembali.
          </div>
        )}

        <main className="flex-1 p-4 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>

      {/* Navigasi Bawah Mobile */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 grid grid-cols-5 h-16">
        {[
          { to: '/', label: 'Dasbor', icon: LayoutDashboard, end: true },
          { to: '/farms', label: 'Lahan', icon: MapPin, end: false },
          { to: '/crop-cycles', label: 'Tanam', icon: Sprout, end: false },
          { to: '/offline-queue', label: 'Sinkron', icon: CloudOff, end: false },
          { to: '/settings', label: 'Lainnya', icon: Settings, end: false },
        ].map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-1 text-[11px] font-medium relative ${
                isActive ? 'text-emerald-700' : 'text-slate-500'
              }`
            }
          >
            <Icon className="w-5 h-5" />
            <span>{label}</span>
            {to === '/offline-queue' && pendingCount > 0 && (
              <span className="absolute top-1.5 right-4 w-4 h-4 rounded-full bg-amber-500 text-white text-[10px] font-bold flex items-center justify-center">
                {pendingCount}
              </span>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
