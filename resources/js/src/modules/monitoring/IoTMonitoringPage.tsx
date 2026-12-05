import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  Battery,
  ChevronRight,
  Code2,
  Copy,
  Cpu,
  Download,
  FileSpreadsheet,
  KeyRound,
  Plus,
  Radio,
  RefreshCw,
  Send,
  Signal,
  Table2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { apiRequest, ApiError, getStoredToken } from '@/services/apiClient';
import { BottomSheet } from '@/components/native/BottomSheet';
import { useToast } from '@/components/native/ToastProvider';
import type { Farm } from '@/types/api';

interface DeviceTypeItem {
  id: string;
  code: string;
  name: string;
  category: string;
  description: string | null;
}

interface SensorParamItem {
  id: string;
  code: string;
  name: string;
  unit: string;
  min_normal: number | null;
  max_normal: number | null;
}

interface DeviceItem {
  id: string;
  farm_id: string;
  device_code: string;
  device_name: string;
  connectivity_type: string;
  status: string;
  last_seen_at: string | null;
  measurements_count: number;
  raw_payloads_count?: number;
  farm?: { id: string; name: string };
  plot?: { id: string; name: string } | null;
  device_type?: DeviceTypeItem;
  latest_health?: {
    battery_level: number | null;
    signal_strength: number | null;
    health_status: string;
    recorded_at: string;
  } | null;
}

interface MeasurementLatest {
  id: string;
  parameter_code: string;
  parameter_name: string;
  measured_value: number;
  unit: string;
  min_normal: number | null;
  max_normal: number | null;
  quality_status: string;
  measured_at: string;
  device_name: string;
}

interface DeviceRecordsResponse {
  device: {
    id: string;
    device_code: string;
    device_name: string;
    status: string;
    connectivity_type: string;
    farm_name: string | null;
    plot_name: string | null;
    device_type: string | null;
    last_seen_at: string | null;
    edge_decision: Record<string, unknown> | null;
    ingest_endpoint: string;
  };
  summary: {
    total_measurements: number;
    total_raw_payloads: number;
  };
  measurements: Array<{
    id: string;
    parameter_code: string | null;
    parameter_name: string;
    measured_value: number;
    unit: string | null;
    quality_status: string;
    measured_at: string | null;
    received_at: string | null;
  }>;
  raw_payloads: Array<{
    id: string;
    event_id: string | null;
    processing_status: string;
    error_message: string | null;
    payload: Record<string, unknown>;
    received_at: string | null;
  }>;
}

function Sparkline({ points }: { points: Array<{ t: string; v: number }> }) {
  if (points.length < 2) {
    return <div className="h-8 flex items-center text-[11px] text-slate-500">Menunggu lebih banyak titik data...</div>;
  }
  const values = points.map((p) => p.v);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const coords = points
    .map((p, idx) => {
      const x = (idx / (points.length - 1)) * 120;
      const y = 26 - ((p.v - min) / span) * 22;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg viewBox="0 0 120 30" className="w-full h-8 overflow-visible">
      <polyline fill="none" stroke="#166534" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" points={coords} />
    </svg>
  );
}

export function IoTMonitoringPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [selectedFarmId, setSelectedFarmId] = useState<string>('');
  const [showRegisterSheet, setShowRegisterSheet] = useState(false);
  const [showTestSheet, setShowTestSheet] = useState(false);
  const [issuedToken, setIssuedToken] = useState<{ code: string; token: string; endpoint: string } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Selected Device Inspector (Rekaman Terolah, Data Mentah JSON & Export Excel/CSV)
  const [inspectedDevice, setInspectedDevice] = useState<DeviceItem | null>(null);
  const [inspectorTab, setInspectorTab] = useState<'records' | 'raw'>('records');
  const [isExporting, setIsExporting] = useState(false);

  const [devForm, setDevForm] = useState({
    farm_id: '',
    device_type_id: '',
    device_code: '',
    device_name: '',
    connectivity_type: 'wifi_mqtt',
  });

  const [testForm, setTestForm] = useState({
    device_token: '',
    soil_moisture: '58.5',
    soil_temperature: '24.2',
    soil_ph: '6.4',
    air_temperature: '27.8',
    air_humidity: '72',
    battery_level: '94',
    signal_strength: '-62',
  });

  const { data: farms = [] } = useQuery({
    queryKey: ['farms'],
    queryFn: async () => (await apiRequest<{ data: Farm[] }>('/farms')).data,
  });

  const activeFarmId = selectedFarmId || farms[0]?.id || '';

  const { data: catalog } = useQuery({
    queryKey: ['iot-catalog'],
    queryFn: async () =>
      (
        await apiRequest<{ data: { device_types: DeviceTypeItem[]; sensor_parameters: SensorParamItem[] } }>(
          '/iot/catalog'
        )
      ).data,
  });

  const { data: devices = [], isLoading: loadingDevices, refetch: refetchDevices } = useQuery({
    queryKey: ['iot-devices', activeFarmId],
    queryFn: async () =>
      (await apiRequest<{ data: DeviceItem[] }>(activeFarmId ? `/devices?farm_id=${activeFarmId}` : '/devices')).data,
  });

  const { data: telemetry, refetch: refetchTelemetry } = useQuery({
    queryKey: ['farm-measurements', activeFarmId],
    queryFn: async () =>
      (
        await apiRequest<{
          data: {
            latest: MeasurementLatest[];
            series: Record<string, Array<{ t: string; v: number }>>;
          };
        }>(`/farms/${activeFarmId}/measurements?hours=72`)
      ).data,
    enabled: Boolean(activeFarmId),
  });

  const {
    data: deviceRecords,
    isLoading: loadingRecords,
    isRefetching: refetchingRecords,
    refetch: refetchDeviceRecords,
  } = useQuery({
    queryKey: ['device-records', inspectedDevice?.id],
    enabled: Boolean(inspectedDevice?.id),
    queryFn: async () =>
      (await apiRequest<{ data: DeviceRecordsResponse }>(`/devices/${inspectedDevice!.id}/records?limit=250`)).data,
  });

  const registerDevice = useMutation({
    mutationFn: () =>
      apiRequest<{ data: { device: DeviceItem; device_token: string; telemetry_endpoint: string } }>('/devices', {
        method: 'POST',
        body: {
          farm_id: devForm.farm_id || activeFarmId,
          device_type_id: devForm.device_type_id || catalog?.device_types[0]?.id,
          device_code: devForm.device_code,
          device_name: devForm.device_name,
          connectivity_type: devForm.connectivity_type,
        },
      }),
    onSuccess: (res) => {
      setShowRegisterSheet(false);
      setFormError(null);
      setIssuedToken({
        code: res.data.device.device_code,
        token: res.data.device_token,
        endpoint: res.data.telemetry_endpoint,
      });
      setTestForm((prev) => ({ ...prev, device_token: res.data.device_token }));
      setDevForm({ farm_id: activeFarmId, device_type_id: '', device_code: '', device_name: '', connectivity_type: 'wifi_mqtt' });
      showToast('Perangkat IoT berhasil didaftarkan.');
      void queryClient.invalidateQueries({ queryKey: ['iot-devices'] });
    },
    onError: (err) => {
      setFormError(err instanceof ApiError ? err.message : 'Gagal mendaftarkan perangkat IoT.');
    },
  });

  const rotateToken = useMutation({
    mutationFn: (deviceId: string) =>
      apiRequest<{ data: { device_token: string } }>(`/devices/${deviceId}/credentials/rotate`, { method: 'POST' }),
    onSuccess: (res, deviceId) => {
      const dev = devices.find((d) => d.id === deviceId);
      setIssuedToken({
        code: dev?.device_code ?? 'DEVICE',
        token: res.data.device_token,
        endpoint: `${window.location.origin}/api/v1/iot/devices/${dev?.device_code ?? 'DEVICE'}/ingest`,
      });
      setTestForm((prev) => ({ ...prev, device_token: res.data.device_token }));
      showToast('Kredensial perangkat berhasil dirotasi.');
    },
  });

  const handleDownloadExport = async (format: 'xls' | 'csv', dataset: 'all' | 'measurements' | 'raw' = 'all') => {
    if (!inspectedDevice) {
      return;
    }
    setIsExporting(true);
    try {
      const token = getStoredToken();
      const res = await fetch(
        `/api/v1/devices/${inspectedDevice.id}/export?format=${format}&dataset=${dataset}`,
        {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        },
      );
      if (!res.ok) {
        showToast('Gagal mengunduh file ekspor data sensor.', 'error');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const ext = format === 'csv' ? 'csv' : 'xls';
      a.download = `agronex-${inspectedDevice.device_code}-${dataset}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast(`File ${format === 'xls' ? 'Excel (.xls)' : 'CSV'} berhasil diunduh.`, 'success');
    } catch {
      showToast('Terjadi kesalahan saat mengunduh file.', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const sendTestTelemetry = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const response = await fetch('/api/v1/iot/v1/telemetry', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-Device-Token': testForm.device_token.trim(),
        },
        body: JSON.stringify({
          event_id: `evt-${Date.now()}`,
          measured_at: new Date().toISOString(),
          readings: {
            soil_moisture: Number(testForm.soil_moisture),
            soil_temperature: Number(testForm.soil_temperature),
            soil_ph: Number(testForm.soil_ph),
            air_temperature: Number(testForm.air_temperature),
            air_humidity: Number(testForm.air_humidity),
          },
          battery_level: Number(testForm.battery_level),
          signal_strength: Number(testForm.signal_strength),
        }),
      });
      const json = await response.json();
      if (!response.ok) {
        showToast(json.message ?? 'Gagal mengirim telemetri.', 'error');
        return;
      }
      setShowTestSheet(false);
      showToast('Telemetri sensor berhasil direkam (raw + normalized).');
      void refetchDevices();
      void refetchTelemetry();
    } catch {
      showToast('Gagal terhubung ke endpoint telemetri.', 'error');
    }
  };

  const onlineCount = devices.filter((d) => d.status === 'online').length;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">Sensor &amp; Perangkat IoT</h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Pantau sensor aktif &amp; klik kartu perangkat mana saja untuk melihat rekaman, data mentah JSON, dan unduh Excel.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowTestSheet(true)}
            className="tap-scale touch-target inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-white border border-slate-300 text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            <Send className="w-4 h-4 text-[#166534]" />
            Uji Telemetri
          </button>
          <button
            type="button"
            onClick={() => setShowRegisterSheet(true)}
            className="tap-scale touch-target inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-[#166534] text-white hover:bg-[#14532d] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Daftar Perangkat
          </button>
        </div>
      </div>

      {/* Farm Selector + Status Strip */}
      <div className="native-card flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between p-3.5 rounded-2xl">
        <div className="flex items-center gap-2.5 flex-1">
          <label htmlFor="iot-farm-select" className="text-xs font-bold text-slate-700 shrink-0">
            Pilih Lahan:
          </label>
          <select
            id="iot-farm-select"
            value={activeFarmId}
            onChange={(e) => setSelectedFarmId(e.target.value)}
            className="flex-1 sm:max-w-xs min-h-[44px] rounded-xl border-2 border-slate-300 px-3 py-2 text-sm font-bold bg-white"
          >
            {farms.length === 0 && <option value="">Belum ada lahan</option>}
            {farms.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center justify-between sm:justify-end gap-3 text-xs">
          <span className="px-3 py-1.5 rounded-md bg-[#e8f0eb] text-[#14532d] font-extrabold border border-[#c3d6ca] num-tabular">
            {onlineCount} / {devices.length} Perangkat Online
          </span>
          <button
            type="button"
            onClick={() => {
              void refetchDevices();
              void refetchTelemetry();
            }}
            className="tap-scale w-10 h-10 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
            title="Segarkan Data Sensor"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* One-time Issued Device Token Banner */}
      {issuedToken && (
        <div className="bg-[#e8f0eb] border-2 border-[#166534] rounded-2xl p-4 space-y-2 text-xs text-slate-900">
          <div className="flex items-center justify-between gap-2">
            <p className="font-extrabold flex items-center gap-1.5 text-[#14532d]">
              <KeyRound className="w-4 h-4 text-[#166534]" />
              Token Kredensial Perangkat ({issuedToken.code}) — Hanya Ditampilkan Sekali
            </p>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(issuedToken.token);
                showToast('Token perangkat disalin.');
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#166534] text-white font-bold cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" /> Salin Token
            </button>
          </div>
          <p className="font-mono bg-white px-3 py-2 rounded-xl border border-slate-300 break-all">
            {issuedToken.token}
          </p>
          <p className="text-[11px] text-slate-700">
            Kirim HTTP POST ke <code className="font-mono font-bold">{issuedToken.endpoint}</code> dengan header{' '}
            <code className="font-mono font-bold">X-Device-Token</code>.
          </p>
        </div>
      )}

      {/* LIVE SENSOR MEASUREMENTS */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm sm:text-base font-extrabold text-slate-900 flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#166534]" />
            Pembacaan Sensor Terbaru &amp; Tren (72 Jam)
          </h2>
        </div>

        {(telemetry?.latest ?? []).length === 0 ? (
          <div className="native-card rounded-2xl p-7 text-center space-y-2">
            <Radio className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-sm font-bold text-slate-800">Belum ada data sensor masuk untuk lahan ini</p>
            <p className="text-xs text-slate-600 max-w-md mx-auto">
              Daftarkan perangkat ESP32/MQTT lalu kirim payload telemetri ke{' '}
              <code>POST /api/v1/iot/devices/00101/ingest</code> atau klik <strong>Uji Telemetri</strong>.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {(telemetry?.latest ?? []).map((item) => (
              <div key={item.id} className="native-card rounded-2xl p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-600 uppercase leading-tight">
                    {item.parameter_name}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold shrink-0 ${
                      item.quality_status === 'warning'
                        ? 'bg-[#b45309] text-white'
                        : 'bg-[#e8f0eb] text-[#14532d]'
                    }`}
                  >
                    {item.quality_status === 'warning' ? 'Perlu Cek' : 'Normal'}
                  </span>
                </div>
                <div className="flex items-baseline gap-1 num-tabular">
                  <span className="text-2xl font-black text-slate-900">{item.measured_value}</span>
                  <span className="text-xs font-semibold text-slate-600">{item.unit}</span>
                </div>
                <Sparkline points={telemetry?.series[item.parameter_code] ?? []} />
                <p className="text-[11px] text-slate-600 truncate">
                  {item.device_name} · {new Date(item.measured_at).toLocaleTimeString('id-ID')}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* REGISTERED DEVICES — SEMUA KARTU BISA DIKLIK UNTUK REKAMAN, DATA MENTAH & EXCEL */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm sm:text-base font-extrabold text-slate-900 flex items-center gap-2">
            <Cpu className="w-4 h-4 text-[#166534]" />
            Perangkat IoT Terdaftar ({devices.length})
          </h2>
          <span className="text-xs text-slate-600 font-medium">
            Klik kartu perangkat untuk lihat Rekaman, Data Mentah &amp; unduh Excel
          </span>
        </div>

        {loadingDevices ? (
          <div className="h-28 bg-white rounded-2xl border border-slate-200 animate-pulse" />
        ) : devices.length === 0 ? (
          <div className="native-card rounded-2xl p-7 text-center text-sm text-slate-600">
            Belum ada perangkat IoT terdaftar. Ketuk <strong>Daftar Perangkat</strong> untuk menambahkan node sensor.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {devices.map((dev) => (
              <div
                key={dev.id}
                role="button"
                tabIndex={0}
                onClick={() => {
                  setInspectorTab('records');
                  setInspectedDevice(dev);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setInspectorTab('records');
                    setInspectedDevice(dev);
                  }
                }}
                className="tap-scale native-card rounded-2xl p-4 space-y-3 cursor-pointer hover:border-[#166534] transition-all text-left group"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-extrabold text-sm text-slate-900 truncate group-hover:text-[#166534]">
                        {dev.device_name}
                      </h3>
                      <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-800">
                        {dev.device_code}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {dev.device_type?.name} · {dev.farm?.name}
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-extrabold shrink-0 ${
                      dev.status === 'online'
                        ? 'bg-[#e8f0eb] text-[#14532d] border border-[#c3d6ca]'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {dev.status === 'online' ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                    {dev.status === 'online' ? 'Online' : 'Offline'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100 text-xs text-slate-600">
                  <div className="flex flex-wrap items-center gap-3 num-tabular">
                    {dev.latest_health?.battery_level !== null && dev.latest_health?.battery_level !== undefined && (
                      <span className="inline-flex items-center gap-1 font-semibold">
                        <Battery className="w-3.5 h-3.5 text-[#166534]" />
                        {dev.latest_health.battery_level}%
                      </span>
                    )}
                    {dev.latest_health?.signal_strength !== null && dev.latest_health?.signal_strength !== undefined && (
                      <span className="inline-flex items-center gap-1 font-semibold">
                        <Signal className="w-3.5 h-3.5 text-[#166534]" />
                        {dev.latest_health.signal_strength} dBm
                      </span>
                    )}
                    <span className="font-bold text-slate-800">{dev.measurements_count} rekaman</span>
                    {dev.raw_payloads_count !== undefined && (
                      <span className="text-slate-600">{dev.raw_payloads_count} mentah</span>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        rotateToken.mutate(dev.id);
                      }}
                      className="tap-scale inline-flex items-center gap-1 text-xs font-bold text-slate-700 hover:text-[#166534] cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5" /> Rotasi Token
                    </button>
                    <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#166534]">
                      Lihat Data &amp; Excel <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ==================== MODAL DETAIL PERANGKAT: REKAMAN + DATA MENTAH + EXPORT EXCEL ==================== */}
      {inspectedDevice && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center md:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={`Rekaman dan Data Mentah ${inspectedDevice.device_name}`}
        >
          <div
            onClick={() => setInspectedDevice(null)}
            aria-hidden="true"
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px] animate-backdrop"
          />

          <div className="relative z-10 w-full md:max-w-4xl bg-white rounded-t-[26px] md:rounded-[26px] border border-slate-200 shadow-2xl max-h-[90dvh] flex flex-col animate-sheet-up">
            {/* Header Modal */}
            <div className="px-5 py-4 sm:px-6 border-b border-slate-200 flex items-start justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base sm:text-lg font-extrabold text-slate-900 truncate">
                    {inspectedDevice.device_name}
                  </h2>
                  <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-md bg-[#e8f0eb] text-[#14532d] border border-[#c3d6ca]">
                    {inspectedDevice.device_code}
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-0.5">
                  {deviceRecords?.device.farm_name ?? inspectedDevice.farm?.name}
                  {deviceRecords?.device.plot_name ? ` · ${deviceRecords.device.plot_name}` : ''} ·{' '}
                  <span className="num-tabular font-semibold">
                    {deviceRecords?.summary.total_measurements ?? inspectedDevice.measurements_count} rekaman terolah ·{' '}
                    {deviceRecords?.summary.total_raw_payloads ?? inspectedDevice.raw_payloads_count ?? 0} paket mentah
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectedDevice(null)}
                aria-label="Tutup detail perangkat"
                className="w-10 h-10 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-800 flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Toolbar Export Excel / CSV & Tabs */}
            <div className="px-5 py-3.5 sm:px-6 bg-[#f3f4f2] border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setInspectorTab('records')}
                  className={`tap-scale min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold cursor-pointer ${
                    inspectorTab === 'records'
                      ? 'bg-[#166534] text-white'
                      : 'bg-white text-slate-800 border border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <Table2 className="w-4 h-4" />
                  Rekaman Sensor ({deviceRecords?.measurements.length ?? 0})
                </button>
                <button
                  type="button"
                  onClick={() => setInspectorTab('raw')}
                  className={`tap-scale min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold cursor-pointer ${
                    inspectorTab === 'raw'
                      ? 'bg-[#166534] text-white'
                      : 'bg-white text-slate-800 border border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <Code2 className="w-4 h-4" />
                  Data Mentah JSON ({deviceRecords?.raw_payloads.length ?? 0})
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => void handleDownloadExport('xls', 'all')}
                  className="tap-scale min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#166534] hover:bg-[#14532d] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  Unduh Excel (.xls)
                </button>
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => void handleDownloadExport('csv', inspectorTab === 'raw' ? 'raw' : 'measurements')}
                  className="tap-scale min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-900 border border-slate-300 text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  Unduh CSV
                </button>
                <button
                  type="button"
                  onClick={() => void refetchDeviceRecords()}
                  title="Segarkan rekaman perangkat"
                  className="tap-scale w-10 h-10 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 flex items-center justify-center cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 ${refetchingRecords ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {/* Body Konten Modal */}
            <div className="p-5 sm:p-6 overflow-y-auto overscroll-contain space-y-4 flex-1 pb-safe">
              {/* Info Endpoint API Perangkat */}
              {deviceRecords?.device.ingest_endpoint && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <span className="font-bold text-slate-700">Endpoint Ingest Perangkat: </span>
                    <code className="font-mono text-[#14532d] font-bold break-all">
                      {deviceRecords.device.ingest_endpoint}
                    </code>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(deviceRecords.device.ingest_endpoint);
                      showToast('URL Endpoint API perangkat berhasil disalin.', 'success');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 font-bold text-slate-800 hover:bg-slate-100 cursor-pointer shrink-0"
                  >
                    <Copy className="w-3.5 h-3.5" /> Salin URL
                  </button>
                </div>
              )}

              {/* Edge Decision Terbaru (mis. dari ESP32 WaterSense 00101) */}
              {deviceRecords?.device.edge_decision && (
                <div className="p-4 rounded-2xl bg-[#e8f0eb] border border-[#c3d6ca] text-xs space-y-1">
                  <p className="font-extrabold text-[#14532d] uppercase tracking-wide">
                    Keputusan Edge Terbaru dari Perangkat ({String(deviceRecords.device.edge_decision.decision_priority ?? 'INFO')})
                  </p>
                  <p className="text-sm font-extrabold text-slate-900">
                    {String(deviceRecords.device.edge_decision.decision_title ?? '-')}
                  </p>
                  {Boolean(deviceRecords.device.edge_decision.decision_explanation) && (
                    <p className="text-slate-700">{String(deviceRecords.device.edge_decision.decision_explanation)}</p>
                  )}
                  {Boolean(deviceRecords.device.edge_decision.decision_actions) && (
                    <p className="font-semibold text-[#14532d]">
                      Tindakan: {String(deviceRecords.device.edge_decision.decision_actions)}
                    </p>
                  )}
                </div>
              )}

              {loadingRecords ? (
                <div className="space-y-2.5 animate-pulse">
                  <div className="h-12 bg-slate-100 rounded-xl" />
                  <div className="h-12 bg-slate-100 rounded-xl" />
                  <div className="h-12 bg-slate-100 rounded-xl" />
                </div>
              ) : inspectorTab === 'records' ? (
                (deviceRecords?.measurements ?? []).length === 0 ? (
                  <div className="p-8 text-center rounded-2xl border border-slate-200 bg-slate-50 space-y-1.5">
                    <Table2 className="w-8 h-8 text-slate-400 mx-auto" />
                    <p className="text-sm font-bold text-slate-800">Belum ada rekaman sensor pada perangkat ini</p>
                    <p className="text-xs text-slate-600">
                      Begitu ESP32/sensor mengirim data ke endpoint di atas, tabel rekaman dan tombol Excel langsung terisi otomatis.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-2xl border border-slate-200">
                    <table className="w-full text-left border-collapse text-xs sm:text-sm">
                      <thead>
                        <tr className="bg-[#166534] text-white">
                          <th className="px-3.5 py-2.5 font-bold">Waktu Ukur</th>
                          <th className="px-3.5 py-2.5 font-bold">Parameter</th>
                          <th className="px-3.5 py-2.5 font-bold">Nilai</th>
                          <th className="px-3.5 py-2.5 font-bold">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 bg-white">
                        {(deviceRecords?.measurements ?? []).map((m) => (
                          <tr key={m.id} className="hover:bg-slate-50">
                            <td className="px-3.5 py-2.5 text-slate-700 whitespace-nowrap num-tabular">
                              {m.measured_at ? new Date(m.measured_at).toLocaleString('id-ID') : '-'}
                            </td>
                            <td className="px-3.5 py-2.5">
                              <p className="font-bold text-slate-900">{m.parameter_name}</p>
                              <p className="text-[11px] font-mono text-slate-500">{m.parameter_code}</p>
                            </td>
                            <td className="px-3.5 py-2.5 font-extrabold text-slate-900 whitespace-nowrap num-tabular">
                              {m.measured_value} <span className="font-semibold text-slate-600">{m.unit}</span>
                            </td>
                            <td className="px-3.5 py-2.5 whitespace-nowrap">
                              <span
                                className={`px-2.5 py-0.5 rounded-md text-[11px] font-extrabold ${
                                  m.quality_status === 'warning'
                                    ? 'bg-[#b45309] text-white'
                                    : 'bg-[#e8f0eb] text-[#14532d]'
                                }`}
                              >
                                {m.quality_status === 'warning' ? 'Perlu Cek' : 'Normal'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )
              ) : (deviceRecords?.raw_payloads ?? []).length === 0 ? (
                <div className="p-8 text-center rounded-2xl border border-slate-200 bg-slate-50 space-y-1.5">
                  <Code2 className="w-8 h-8 text-slate-400 mx-auto" />
                  <p className="text-sm font-bold text-slate-800">Belum ada paket data mentah JSON yang diterima</p>
                  <p className="text-xs text-slate-600">
                    Setiap paket JSON asli dari ESP32 (`ph_raw`, `tds_raw`, `turbidity_voltage`, dll.) akan tercatat utuh di sini.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {(deviceRecords?.raw_payloads ?? []).map((raw, idx) => (
                    <div key={raw.id} className="rounded-2xl border border-slate-200 overflow-hidden bg-white">
                      <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-extrabold text-slate-900">Paket #{idx + 1}</span>
                          <span className="text-slate-600 num-tabular">
                            {raw.received_at ? new Date(raw.received_at).toLocaleString('id-ID') : '-'}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase ${
                              raw.processing_status === 'processed'
                                ? 'bg-[#e8f0eb] text-[#14532d]'
                                : 'bg-[#fef3c7] text-[#78350f]'
                            }`}
                          >
                            {raw.processing_status}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(JSON.stringify(raw.payload, null, 2));
                            showToast('JSON data mentah berhasil disalin.', 'success');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-800 font-bold hover:bg-slate-100 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" /> Salin JSON
                        </button>
                      </div>
                      <pre className="p-3.5 text-xs font-mono text-slate-800 bg-slate-50/50 overflow-x-auto leading-relaxed">
                        {JSON.stringify(raw.payload, null, 2)}
                      </pre>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* BottomSheet Register Device */}
      <BottomSheet
        open={showRegisterSheet}
        onClose={() => setShowRegisterSheet(false)}
        title="Daftarkan Perangkat IoT Baru"
        subtitle="Token kredensial unik akan dibuat & di-hash secara aman"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            registerDevice.mutate();
          }}
          className="space-y-3.5"
        >
          {formError && <div className="p-2.5 rounded-xl bg-[#fee2e2] border border-[#dc2626] text-xs text-[#991b1b]">{formError}</div>}
          <div>
            <label className="block text-xs font-bold text-slate-700">Lahan</label>
            <select
              required
              value={devForm.farm_id || activeFarmId}
              onChange={(e) => setDevForm({ ...devForm, farm_id: e.target.value })}
              className="mt-1 w-full min-h-[44px] rounded-xl border-2 border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {farms.map((f) => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700">Jenis Perangkat</label>
            <select
              required
              value={devForm.device_type_id || catalog?.device_types[0]?.id || ''}
              onChange={(e) => setDevForm({ ...devForm, device_type_id: e.target.value })}
              className="mt-1 w-full min-h-[44px] rounded-xl border-2 border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {(catalog?.device_types ?? []).map((t) => (
                <option key={t.id} value={t.id}>{t.name} ({t.code})</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-bold text-slate-700">Kode Unik</label>
              <input
                type="text"
                required
                placeholder="00102"
                value={devForm.device_code}
                onChange={(e) => setDevForm({ ...devForm, device_code: e.target.value })}
                className="mt-1 w-full min-h-[44px] rounded-xl border-2 border-slate-300 px-3 py-2 text-sm uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">Konektivitas</label>
              <select
                value={devForm.connectivity_type}
                onChange={(e) => setDevForm({ ...devForm, connectivity_type: e.target.value })}
                className="mt-1 w-full min-h-[44px] rounded-xl border-2 border-slate-300 px-2.5 py-2 text-sm bg-white"
              >
                <option value="wifi_mqtt">WiFi / MQTT</option>
                <option value="lorawan">LoRaWAN</option>
                <option value="gsm">GSM / 4G</option>
                <option value="edge_sync">Edge Local-First</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700">Nama Perangkat</label>
            <input
              type="text"
              required
              placeholder="WaterSense Blok B"
              value={devForm.device_name}
              onChange={(e) => setDevForm({ ...devForm, device_name: e.target.value })}
              className="mt-1 w-full min-h-[44px] rounded-xl border-2 border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={registerDevice.isPending}
            className="tap-scale touch-target w-full rounded-xl bg-[#166534] text-white py-3 text-sm font-extrabold hover:bg-[#14532d] cursor-pointer"
          >
            {registerDevice.isPending ? 'Mendaftarkan...' : 'Daftarkan & Buat Token'}
          </button>
        </form>
      </BottomSheet>

      {/* BottomSheet Test Telemetry Ingestion */}
      <BottomSheet
        open={showTestSheet}
        onClose={() => setShowTestSheet(false)}
        title="Uji Kirim Telemetri Perangkat"
        subtitle="Mengirim payload asli ke POST /api/v1/iot/v1/telemetry (raw + normalized)"
      >
        <form onSubmit={sendTestTelemetry} className="space-y-3">
          <div>
            <label className="block text-xs font-bold text-slate-700">Token Perangkat (X-Device-Token)</label>
            <input
              type="text"
              required
              placeholder="agronex_water_00101_dummy1"
              value={testForm.device_token}
              onChange={(e) => setTestForm({ ...testForm, device_token: e.target.value })}
              className="mt-1 w-full min-h-[44px] rounded-xl border-2 border-slate-300 px-3 py-2 text-xs font-mono"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-bold text-slate-700">Kelembapan Tanah (%)</label>
              <input type="number" step="0.1" value={testForm.soil_moisture} onChange={(e) => setTestForm({ ...testForm, soil_moisture: e.target.value })} className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">pH Tanah</label>
              <input type="number" step="0.1" value={testForm.soil_ph} onChange={(e) => setTestForm({ ...testForm, soil_ph: e.target.value })} className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">Suhu Tanah (°C)</label>
              <input type="number" step="0.1" value={testForm.soil_temperature} onChange={(e) => setTestForm({ ...testForm, soil_temperature: e.target.value })} className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">Suhu Udara (°C)</label>
              <input type="number" step="0.1" value={testForm.air_temperature} onChange={(e) => setTestForm({ ...testForm, air_temperature: e.target.value })} className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">Kelembapan Udara (%)</label>
              <input type="number" step="0.1" value={testForm.air_humidity} onChange={(e) => setTestForm({ ...testForm, air_humidity: e.target.value })} className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">Baterai (%)</label>
              <input type="number" step="1" value={testForm.battery_level} onChange={(e) => setTestForm({ ...testForm, battery_level: e.target.value })} className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>
          <button
            type="submit"
            className="tap-scale touch-target w-full rounded-xl bg-[#166534] text-white py-3 text-sm font-extrabold hover:bg-[#14532d] cursor-pointer"
          >
            Kirim Telemetri Sekarang
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}
