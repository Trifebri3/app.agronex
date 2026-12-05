import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  Battery,
  Copy,
  Cpu,
  KeyRound,
  Plus,
  Radio,
  RefreshCw,
  Send,
  Signal,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { apiRequest, ApiError } from '@/services/apiClient';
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

function Sparkline({ points }: { points: Array<{ t: string; v: number }> }) {
  if (points.length < 2) {
    return <div className="h-8 flex items-center text-[10px] text-slate-400">Menunggu lebih banyak titik data...</div>;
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
      <polyline fill="none" stroke="#059669" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" points={coords} />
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
        endpoint: `${window.location.origin}/api/v1/iot/v1/telemetry`,
      });
      setTestForm((prev) => ({ ...prev, device_token: res.data.device_token }));
      showToast('Kredensial perangkat berhasil dirotasi.');
    },
  });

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
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">Sensor &amp; Perangkat IoT</h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Pantau sensor aktif (SoilSense, WaterSense, EnviroSense, Edge Controller) &amp; data telemetri real-time.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowTestSheet(true)}
            className="tap-scale inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Send className="w-4 h-4 text-emerald-600" />
            Uji Telemetri
          </button>
          <button
            type="button"
            onClick={() => setShowRegisterSheet(true)}
            className="tap-scale inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Daftar Perangkat
          </button>
        </div>
      </div>

      {/* Farm Selector + Status Strip */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between bg-white p-3.5 rounded-2xl border border-slate-200/90">
        <div className="flex items-center gap-2.5 flex-1">
          <label className="text-xs font-bold text-slate-600 shrink-0">Pilih Lahan:</label>
          <select
            value={activeFarmId}
            onChange={(e) => setSelectedFarmId(e.target.value)}
            className="flex-1 sm:max-w-xs rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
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
          <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 font-semibold border border-emerald-200">
            {onlineCount} / {devices.length} Perangkat Online
          </span>
          <button
            type="button"
            onClick={() => {
              void refetchDevices();
              void refetchTelemetry();
            }}
            className="tap-scale p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
            title="Segarkan Data Sensor"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* One-time Issued Device Token Banner */}
      {issuedToken && (
        <div className="bg-emerald-50 border border-emerald-300 rounded-2xl p-4 space-y-2 text-xs text-emerald-950">
          <div className="flex items-center justify-between gap-2">
            <p className="font-bold flex items-center gap-1.5">
              <KeyRound className="w-4 h-4 text-emerald-700" />
              Token Kredensial Perangkat ({issuedToken.code}) — Hanya Ditampilkan Sekali
            </p>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(issuedToken.token);
                showToast('Token perangkat disalin.');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-700 text-white font-semibold cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" /> Salin Token
            </button>
          </div>
          <p className="font-mono bg-white px-3 py-2 rounded-xl border border-emerald-200 break-all">
            {issuedToken.token}
          </p>
          <p className="text-[11px] text-emerald-800">
            Kirim HTTP POST ke <code className="font-mono">{issuedToken.endpoint}</code> dengan header{' '}
            <code className="font-mono">X-Device-Token</code> atau uji langsung melalui tombol <strong>Uji Telemetri</strong>.
          </p>
        </div>
      )}

      {/* LIVE SENSOR MEASUREMENTS */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-600" />
            Pembacaan Sensor Terbaru &amp; Tren (72 Jam)
          </h2>
        </div>

        {(telemetry?.latest ?? []).length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-7 text-center space-y-2">
            <Radio className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-800">Belum ada data sensor masuk untuk lahan ini</p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Daftarkan perangkat ESP32/MQTT (SoilSense, WaterSense, EnviroSense) lalu kirim payload telemetri ke{' '}
              <code>POST /api/v1/iot/v1/telemetry</code> atau klik <strong>Uji Telemetri</strong> dengan token perangkat.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {(telemetry?.latest ?? []).map((item) => (
              <div key={item.id} className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-500 uppercase leading-tight">
                    {item.parameter_name}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                      item.quality_status === 'warning'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    {item.quality_status === 'warning' ? 'Perlu Cek' : 'Normal'}
                  </span>
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="text-2xl font-extrabold text-slate-900">{item.measured_value}</span>
                  <span className="text-xs font-semibold text-slate-500">{item.unit}</span>
                </div>
                <Sparkline points={telemetry?.series[item.parameter_code] ?? []} />
                <p className="text-[10px] text-slate-400 truncate">
                  {item.device_name} · {new Date(item.measured_at).toLocaleTimeString('id-ID')}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* REGISTERED DEVICES */}
      <section className="space-y-3">
        <h2 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2">
          <Cpu className="w-4 h-4 text-emerald-600" />
          Perangkat IoT Terdaftar ({devices.length})
        </h2>

        {loadingDevices ? (
          <div className="h-28 bg-white rounded-2xl border border-slate-200 animate-pulse" />
        ) : devices.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-7 text-center text-sm text-slate-500">
            Belum ada perangkat IoT terdaftar. Ketuk <strong>Daftar Perangkat</strong> untuk menambahkan node sensor atau controller.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {devices.map((dev) => (
              <div key={dev.id} className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-sm text-slate-900 truncate">{dev.device_name}</h3>
                      <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                        {dev.device_code}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {dev.device_type?.name} · {dev.farm?.name}
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                      dev.status === 'online'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {dev.status === 'online' ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                    {dev.status === 'online' ? 'Online' : 'Offline'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs text-slate-500">
                  <div className="flex items-center gap-3">
                    {dev.latest_health?.battery_level !== null && dev.latest_health?.battery_level !== undefined && (
                      <span className="inline-flex items-center gap-1">
                        <Battery className="w-3.5 h-3.5 text-emerald-600" />
                        {dev.latest_health.battery_level}%
                      </span>
                    )}
                    {dev.latest_health?.signal_strength !== null && dev.latest_health?.signal_strength !== undefined && (
                      <span className="inline-flex items-center gap-1">
                        <Signal className="w-3.5 h-3.5 text-emerald-600" />
                        {dev.latest_health.signal_strength} dBm
                      </span>
                    )}
                    <span>{dev.measurements_count} data</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => rotateToken.mutate(dev.id)}
                    className="tap-scale inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5" /> Rotasi Token
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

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
          {formError && <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">{formError}</div>}
          <div>
            <label className="block text-xs font-semibold text-slate-700">Lahan</label>
            <select
              required
              value={devForm.farm_id || activeFarmId}
              onChange={(e) => setDevForm({ ...devForm, farm_id: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white"
            >
              {farms.map((f) => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Jenis Perangkat</label>
            <select
              required
              value={devForm.device_type_id || catalog?.device_types[0]?.id || ''}
              onChange={(e) => setDevForm({ ...devForm, device_type_id: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white"
            >
              {(catalog?.device_types ?? []).map((t) => (
                <option key={t.id} value={t.id}>{t.name} ({t.code})</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Kode Unik</label>
              <input
                type="text"
                required
                placeholder="SOIL-01"
                value={devForm.device_code}
                onChange={(e) => setDevForm({ ...devForm, device_code: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Konektivitas</label>
              <select
                value={devForm.connectivity_type}
                onChange={(e) => setDevForm({ ...devForm, connectivity_type: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2.5 text-sm bg-white"
              >
                <option value="wifi_mqtt">WiFi / MQTT</option>
                <option value="lorawan">LoRaWAN</option>
                <option value="gsm">GSM / 4G</option>
                <option value="edge_sync">Edge Local-First</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Nama Perangkat</label>
            <input
              type="text"
              required
              placeholder="SoilSense Blok Utara A"
              value={devForm.device_name}
              onChange={(e) => setDevForm({ ...devForm, device_name: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={registerDevice.isPending}
            className="tap-scale w-full rounded-xl bg-emerald-600 text-white py-3 text-sm font-semibold hover:bg-emerald-700 cursor-pointer"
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
            <label className="block text-xs font-semibold text-slate-700">Token Perangkat (X-Device-Token)</label>
            <input
              type="text"
              required
              placeholder="trx_dev_..."
              value={testForm.device_token}
              onChange={(e) => setTestForm({ ...testForm, device_token: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-xs font-mono"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Kelembapan Tanah (%)</label>
              <input type="number" step="0.1" value={testForm.soil_moisture} onChange={(e) => setTestForm({ ...testForm, soil_moisture: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">pH Tanah</label>
              <input type="number" step="0.1" value={testForm.soil_ph} onChange={(e) => setTestForm({ ...testForm, soil_ph: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Suhu Tanah (°C)</label>
              <input type="number" step="0.1" value={testForm.soil_temperature} onChange={(e) => setTestForm({ ...testForm, soil_temperature: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Suhu Udara (°C)</label>
              <input type="number" step="0.1" value={testForm.air_temperature} onChange={(e) => setTestForm({ ...testForm, air_temperature: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Kelembapan Udara (%)</label>
              <input type="number" step="0.1" value={testForm.air_humidity} onChange={(e) => setTestForm({ ...testForm, air_humidity: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Baterai (%)</label>
              <input type="number" step="1" value={testForm.battery_level} onChange={(e) => setTestForm({ ...testForm, battery_level: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
            </div>
          </div>
          <button
            type="submit"
            className="tap-scale w-full rounded-xl bg-emerald-600 text-white py-3 text-sm font-semibold hover:bg-emerald-700 cursor-pointer"
          >
            Kirim Telemetri Sekarang
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}

