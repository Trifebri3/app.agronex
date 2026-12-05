<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Device;
use App\Models\DeviceType;
use App\Models\Farm;
use App\Models\SensorMeasurement;
use App\Models\SensorParameter;
use App\Services\IAM\RbacService;
use App\Services\IoT\IoTDeviceService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

class IoTController extends Controller
{
    public function __construct(
        public IoTDeviceService $iotService,
        public RbacService $rbac,
    ) {}

    public function catalog(): JsonResponse
    {
        return response()->json([
            'data' => [
                'device_types' => DeviceType::query()->orderBy('category')->orderBy('name')->get(),
                'sensor_parameters' => SensorParameter::query()->orderBy('name')->get(),
            ],
        ]);
    }

    public function devices(Request $request): JsonResponse
    {
        $farmIds = $this->rbac->accessibleFarmIds($request->user());

        $query = Device::query()
            ->whereIn('farm_id', $farmIds)
            ->with([
                'farm:id,name',
                'plot:id,farm_id,name',
                'deviceType',
                'healthLogs' => fn ($q) => $q->orderByDesc('recorded_at')->limit(1),
            ])
            ->withCount(['measurements', 'rawPayloads'])
            ->orderByDesc('last_seen_at')
            ->orderBy('device_name');

        if ($request->filled('farm_id')) {
            $query->where('farm_id', (string) $request->string('farm_id'));
        }

        $devices = $query->get()->map(function (Device $device): array {
            $latestHealth = $device->healthLogs->first();

            return [
                'id' => $device->id,
                'farm_id' => $device->farm_id,
                'plot_id' => $device->plot_id,
                'device_code' => $device->device_code,
                'device_name' => $device->device_name,
                'hardware_version' => $device->hardware_version,
                'firmware_version' => $device->firmware_version,
                'connectivity_type' => $device->connectivity_type,
                'status' => $device->status,
                'last_seen_at' => $device->last_seen_at?->toIso8601String(),
                'measurements_count' => $device->measurements_count,
                'raw_payloads_count' => $device->raw_payloads_count,
                'farm' => $device->farm,
                'plot' => $device->plot,
                'device_type' => $device->deviceType,
                'latest_health' => $latestHealth ? [
                    'battery_level' => $latestHealth->battery_level,
                    'signal_strength' => $latestHealth->signal_strength,
                    'uptime_seconds' => $latestHealth->uptime_seconds,
                    'health_status' => $latestHealth->health_status,
                    'recorded_at' => $latestHealth->recorded_at?->toIso8601String(),
                ] : null,
            ];
        });

        return response()->json(['data' => $devices]);
    }

    public function storeDevice(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'farm_id' => ['required', 'string', 'exists:farms,id'],
            'plot_id' => ['nullable', 'string', 'exists:plots,id'],
            'device_type_id' => ['required', 'string', 'exists:device_types,id'],
            'device_code' => ['required', 'string', 'max:80', 'unique:devices,device_code'],
            'device_name' => ['required', 'string', 'max:140'],
            'hardware_version' => ['nullable', 'string', 'max:40'],
            'firmware_version' => ['nullable', 'string', 'max:40'],
            'connectivity_type' => ['nullable', 'string', Rule::in(['wifi_mqtt', 'lorawan', 'gsm', 'edge_sync'])],
        ]);

        $farm = Farm::query()->findOrFail($validated['farm_id']);
        Gate::authorize('update', $farm);

        $result = $this->iotService->registerDevice($farm, $request->user(), $validated, $request);

        return response()->json([
            'message' => 'Perangkat IoT berhasil didaftarkan. Simpan token perangkat karena hanya ditampilkan sekali.',
            'data' => [
                'device' => $result['device'],
                'device_token' => $result['plain_token'],
                'telemetry_endpoint' => url('/api/v1/iot/v1/telemetry'),
            ],
        ], 201);
    }

    public function rotateCredential(Request $request, Device $device): JsonResponse
    {
        Gate::authorize('update', $device->farm);

        $token = $this->iotService->rotateCredential($device, $request->user(), $request);

        return response()->json([
            'message' => 'Kredensial perangkat berhasil dirotasi. Kredensial lama telah dicabut.',
            'data' => [
                'device_id' => $device->id,
                'device_token' => $token,
            ],
        ]);
    }

    public function health(Device $device): JsonResponse
    {
        Gate::authorize('view', $device->farm);

        $logs = $device->healthLogs()->orderByDesc('recorded_at')->limit(30)->get();

        return response()->json([
            'data' => [
                'device' => $device->load(['deviceType', 'farm:id,name', 'plot:id,name']),
                'health_logs' => $logs,
            ],
        ]);
    }

    /**
     * Device-authenticated REST telemetry ingestion endpoint (also used by MQTT/Edge gateways).
     */
    public function ingestTelemetry(Request $request): JsonResponse
    {
        $plainToken = (string) ($request->header('X-Device-Token') ?: $request->bearerToken() ?: '');
        if ($plainToken === '') {
            return response()->json([
                'message' => 'Token perangkat (X-Device-Token atau Bearer) wajib disertakan.',
            ], 401);
        }

        $device = $this->iotService->authenticateDeviceToken($plainToken);
        if ($device === null) {
            return response()->json([
                'message' => 'Kredensial perangkat tidak valid, dicabut, atau kedaluwarsa.',
            ], 401);
        }

        $validated = $request->validate([
            'event_id' => ['nullable', 'string', 'max:100'],
            'measured_at' => ['nullable', 'date'],
            'readings' => ['required', 'array', 'min:1'],
            'battery_level' => ['nullable', 'numeric', 'between:0,100'],
            'signal_strength' => ['nullable', 'integer', 'between:-150,0'],
            'uptime_seconds' => ['nullable', 'integer', 'min:0'],
        ]);

        $result = $this->iotService->ingestTelemetry($device, $validated);

        return response()->json([
            'message' => $result['status'] === 'duplicate'
                ? 'Payload telemetri duplikat diabaikan (proteksi replay aktif).'
                : 'Telemetri sensor berhasil direkam (raw + normalized).',
            'data' => $result,
        ], $result['status'] === 'duplicate' ? 200 : 201);
    }

    /**
     * Device-code ingestion endpoint designed for ESP32 / Arduino / Sensor Air (e.g. kode 00101).
     * Accepts both nested `readings` and flat hardware keys (`ph`, `ec`, `tds`, `do`, `suhu`, `turbidity`, `level`).
     */
    public function ingestByDeviceCode(Request $request, string $deviceCode): JsonResponse
    {
        $plainToken = (string) (
            $request->header('X-Device-Token')
            ?: $request->bearerToken()
            ?: $request->input('token')
            ?: $request->input('api_key')
            ?: ''
        );

        if ($plainToken === '') {
            return response()->json([
                'message' => 'Token perangkat wajib disertakan melalui header X-Device-Token, Authorization Bearer, atau field token.',
            ], 401);
        }

        $device = $this->iotService->authenticateDeviceToken($plainToken);
        if ($device === null || strtoupper($device->device_code) !== strtoupper(trim($deviceCode))) {
            return response()->json([
                'message' => "Kredensial perangkat tidak valid atau tidak cocok dengan kode perangkat {$deviceCode}.",
            ], 401);
        }

        $device->load(['deviceType:id,code,name']);
        $deviceTypeCode = strtoupper((string) ($device->deviceType?->code ?? ''));
        $defaultTempCode = match ($deviceTypeCode) {
            'ENVIROSENSE' => 'air_temperature',
            'SOILSENSE' => 'soil_temperature',
            default => 'water_temperature',
        };

        $rawReadings = is_array($request->input('readings')) ? $request->input('readings') : [];
        $flatCandidates = $request->except([
            'readings', 'event_id', 'measured_at', 'battery_level', 'battery',
            'signal_strength', 'rssi', 'uptime_seconds', 'uptime', 'token', 'api_key',
            'device_id', 'ph_raw', 'tds_raw', 'turbidity_raw', 'turbidity_voltage',
            'decision_priority', 'decision_title', 'decision_explanation', 'decision_actions', 'demo_mode',
            'mode', 'data_source', 'status_hujan', 'simulation',
        ]);

        $aliasMap = [
            'ph' => 'water_ph',
            'water_ph' => 'water_ph',
            'ec' => 'water_ec',
            'water_ec' => 'water_ec',
            'tds' => 'water_tds',
            'tds_ppm' => 'water_tds',
            'ppm' => 'water_tds',
            'water_tds' => 'water_tds',
            'do' => 'dissolved_oxygen',
            'oxygen' => 'dissolved_oxygen',
            'dissolved_oxygen' => 'dissolved_oxygen',
            'temp' => $defaultTempCode,
            'temperature' => $defaultTempCode,
            'temperature_c' => $defaultTempCode,
            'suhu' => $defaultTempCode,
            'suhu_air' => 'water_temperature',
            'suhu_udara' => 'air_temperature',
            'water_temp' => 'water_temperature',
            'water_temperature' => 'water_temperature',
            'turbidity' => 'water_turbidity',
            'turbidity_demo_index' => 'water_turbidity',
            'kekeruhan' => 'water_turbidity',
            'ntu' => 'water_turbidity',
            'water_turbidity' => 'water_turbidity',
            'level' => 'water_level',
            'tinggi_air' => 'water_level',
            'water_level' => 'water_level',
            'soil_moisture' => 'soil_moisture',
            'soil_ph' => 'soil_ph',
            'soil_ec' => 'soil_ec',
            'soil_temperature' => 'soil_temperature',
            'air_temperature' => 'air_temperature',
            'air_humidity' => 'air_humidity',
            'kelembapan' => 'air_humidity',
            'humidity' => 'air_humidity',
            'rh' => 'air_humidity',
            'tekanan' => 'air_pressure',
            'pressure' => 'air_pressure',
            'air_pressure' => 'air_pressure',
            'cahaya' => 'light_intensity',
            'lux' => 'light_intensity',
            'light' => 'light_intensity',
            'light_lux' => 'light_intensity',
            'light_intensity' => 'light_intensity',
            'kecepatan_angin' => 'wind_speed',
            'angin' => 'wind_speed',
            'wind' => 'wind_speed',
            'wind_speed' => 'wind_speed',
            'curah_hujan' => 'rainfall',
            'hujan' => 'rainfall',
            'rain' => 'rainfall',
            'rainfall' => 'rainfall',
        ];

        $normalizedReadings = [];
        foreach (array_merge($flatCandidates, $rawReadings) as $key => $val) {
            if (! is_numeric($val)) {
                continue;
            }
            $lowerKey = strtolower(trim((string) $key));
            if ($lowerKey === 'ph_demo_estimate') {
                continue;
            }
            $mapped = $aliasMap[$lowerKey] ?? $lowerKey;
            $normalizedReadings[$mapped] = (float) $val;
        }

        // Fallback khusus firmware WaterSense ESP32: bila `ph` null, gunakan `ph_demo_estimate`
        if (! isset($normalizedReadings['water_ph']) && is_numeric($request->input('ph_demo_estimate'))) {
            $normalizedReadings['water_ph'] = round((float) $request->input('ph_demo_estimate'), 2);
        }

        // Otomatis hitung estimasi EC larutan (mS/cm) dari TDS (ppm) bila ESP32 hanya mengirim `tds_ppm`
        if (! isset($normalizedReadings['water_ec']) && isset($normalizedReadings['water_tds'])) {
            $normalizedReadings['water_ec'] = round($normalizedReadings['water_tds'] / 500, 2);
        }

        if ($normalizedReadings === []) {
            return response()->json([
                'message' => 'Minimal satu nilai pembacaan sensor numerik wajib dikirim (contoh: suhu, kelembapan, tekanan, cahaya, kecepatan_angin, curah_hujan, ph, tds_ppm).',
            ], 422);
        }

        $edgeMeta = array_filter([
            'ph_raw' => $request->input('ph_raw'),
            'tds_raw' => $request->input('tds_raw'),
            'turbidity_raw' => $request->input('turbidity_raw'),
            'turbidity_voltage' => $request->input('turbidity_voltage'),
            'ph_demo_estimate' => $request->input('ph_demo_estimate'),
            'turbidity_demo_index' => $request->input('turbidity_demo_index'),
            'decision_priority' => $request->input('decision_priority'),
            'decision_title' => $request->input('decision_title'),
            'decision_explanation' => $request->input('decision_explanation'),
            'decision_actions' => $request->input('decision_actions'),
            'demo_mode' => $request->input('demo_mode'),
            'mode' => $request->input('mode'),
            'data_source' => $request->input('data_source'),
            'status_hujan' => $request->input('status_hujan'),
            'simulation' => $request->input('simulation'),
        ], fn ($v): bool => $v !== null);

        $payload = [
            'event_id' => $request->input('event_id'),
            'measured_at' => $request->input('measured_at'),
            'readings' => $normalizedReadings,
            'edge_meta' => $edgeMeta,
            'battery_level' => $request->input('battery_level', $request->input('battery')),
            'signal_strength' => $request->input('signal_strength', $request->input('rssi')),
            'uptime_seconds' => $request->input('uptime_seconds', $request->input('uptime')),
        ];

        $result = $this->iotService->ingestTelemetry($device, $payload);

        if ($edgeMeta !== []) {
            $existingMeta = is_array($device->metadata) ? $device->metadata : [];
            $device->update([
                'metadata' => array_merge($existingMeta, ['last_edge_payload' => $edgeMeta]),
            ]);
        }

        $device->load(['farm:id,name', 'plot:id,name']);

        return response()->json([
            'message' => $result['status'] === 'duplicate'
                ? 'Payload duplikat diabaikan (proteksi replay aktif).'
                : "Data perangkat {$device->device_code} ({$device->device_name}) berhasil diproses dan disinkronkan ke akun.",
            'data' => [
                'device' => [
                    'device_code' => $device->device_code,
                    'device_name' => $device->device_name,
                    'device_type' => $device->deviceType?->code,
                    'status' => $device->status,
                    'farm_name' => $device->farm?->name,
                    'plot_name' => $device->plot?->name,
                    'last_seen_at' => $device->last_seen_at?->toIso8601String(),
                ],
                'ingestion' => $result,
                'normalized_readings' => $normalizedReadings,
                'edge_decision' => $edgeMeta !== [] ? $edgeMeta : null,
                'water_analysis' => $deviceTypeCode === 'ENVIROSENSE' ? null : $this->analyzeWaterReadings($normalizedReadings),
                'environment_analysis' => $deviceTypeCode === 'ENVIROSENSE' ? $this->analyzeEnvironmentReadings($normalizedReadings) : null,
            ],
        ], $result['status'] === 'duplicate' ? 200 : 201);
    }

    /**
     * Fetch latest readings & instant water analysis for a specific device code (e.g. 00101).
     */
    public function latestByDeviceCode(Request $request, string $deviceCode): JsonResponse
    {
        $plainToken = (string) (
            $request->header('X-Device-Token')
            ?: $request->bearerToken()
            ?: $request->query('token')
            ?: ''
        );

        if ($plainToken === '') {
            return response()->json([
                'message' => 'Token perangkat wajib disertakan melalui header X-Device-Token, Bearer, atau query ?token=...',
            ], 401);
        }

        $device = $this->iotService->authenticateDeviceToken($plainToken);
        if ($device === null || strtoupper($device->device_code) !== strtoupper(trim($deviceCode))) {
            return response()->json([
                'message' => "Kredensial perangkat tidak valid atau tidak cocok dengan kode perangkat {$deviceCode}.",
            ], 401);
        }

        $device->load(['farm:id,name', 'plot:id,name', 'deviceType:id,code,name']);

        $recent = $device->measurements()
            ->with('parameter:id,code,name,unit,min_normal,max_normal')
            ->orderByDesc('measured_at')
            ->orderByDesc('id')
            ->limit(60)
            ->get()
            ->unique('parameter_id')
            ->values();

        $valuesMap = [];
        $latestList = $recent->map(function (SensorMeasurement $m) use (&$valuesMap): array {
            $valuesMap[$m->parameter->code] = (float) $m->measured_value;

            return [
                'parameter_code' => $m->parameter->code,
                'parameter_name' => $m->parameter->name,
                'value' => (float) $m->measured_value,
                'unit' => $m->unit,
                'quality_status' => $m->quality_status,
                'measured_at' => $m->measured_at->toIso8601String(),
            ];
        });

        return response()->json([
            'data' => [
                'device' => [
                    'device_code' => $device->device_code,
                    'device_name' => $device->device_name,
                    'device_type' => $device->deviceType?->name,
                    'status' => $device->status,
                    'farm_name' => $device->farm?->name,
                    'plot_name' => $device->plot?->name,
                    'last_seen_at' => $device->last_seen_at?->toIso8601String(),
                ],
                'latest_readings' => $latestList,
                'edge_decision' => $device->metadata['last_edge_payload'] ?? null,
                'water_analysis' => strtoupper((string) ($device->deviceType?->code ?? '')) === 'ENVIROSENSE'
                    ? null
                    : $this->analyzeWaterReadings($valuesMap),
                'environment_analysis' => strtoupper((string) ($device->deviceType?->code ?? '')) === 'ENVIROSENSE'
                    ? $this->analyzeEnvironmentReadings($valuesMap)
                    : null,
            ],
        ]);
    }

    /**
     * @param  array<string, float>  $readings
     * @return array{status: string, warnings: array<int, string>, actions: array<int, string>}
     */
    protected function analyzeEnvironmentReadings(array $readings): array
    {
        $warnings = [];
        $actions = [];

        if (isset($readings['air_temperature'])) {
            $t = $readings['air_temperature'];
            if ($t > 33) {
                $warnings[] = "Suhu udara tinggi ({$t} °C).";
                $actions[] = 'Hindari penyemprotan pupuk daun di jam terik; aktifkan naungan atau misting singkat.';
            } elseif ($t < 16) {
                $actions[] = "Suhu udara sejuk ({$t} °C): lakukan penyiraman setelah matahari naik pukul 07:30 WIB.";
            } else {
                $actions[] = "Suhu udara nyaman ({$t} °C) untuk fotosintesis tanaman.";
            }
        }

        if (isset($readings['air_humidity']) && $readings['air_humidity'] > 84) {
            $warnings[] = "Kelembapan udara tinggi ({$readings['air_humidity']}%).";
            $actions[] = 'Waspadai embun tepung/jamur daun: jaga sirkulasi udara dan hindari penyiraman tajuk sore hari.';
        }

        if (isset($readings['wind_speed']) && $readings['wind_speed'] > 10) {
            $warnings[] = "Angin cukup kencang ({$readings['wind_speed']} m/s).";
            $actions[] = 'Tunda penyemprotan pestisida/pupuk daun agar semprotan tidak terbawa angin dan cek ajir tanaman.';
        }

        if (isset($readings['rainfall']) && $readings['rainfall'] > 0) {
            $actions[] = "Terdeteksi hujan ({$readings['rainfall']} mm): tunda jadwal penyiraman otomatis dan cek drainase bedengan.";
        }

        if ($actions === []) {
            $actions[] = 'Data stasiun cuaca EnviroSense terekam dengan baik dan tersinkron ke Monitoring serta Keputusan Cepat.';
        }

        $status = count($warnings) >= 2
            ? 'Segera Tangani'
            : (count($warnings) === 1 ? 'Perlu Penyesuaian' : 'Aman');

        return [
            'status' => $status,
            'warnings' => $warnings,
            'actions' => $actions,
        ];
    }

    /**
     * @param  array<string, float>  $readings
     * @return array{status: string, warnings: array<int, string>, actions: array<int, string>}
     */
    protected function analyzeWaterReadings(array $readings): array
    {
        $warnings = [];
        $actions = [];

        if (isset($readings['water_ph'])) {
            $ph = $readings['water_ph'];
            if ($ph < 5.5) {
                $warnings[] = "pH air terlalu asam ({$ph}).";
                $actions[] = 'Naikkan pH air menuju 6,0–6,5 menggunakan pH Up atau aerasi sebelum menyiram/melarutkan pupuk.';
            } elseif ($ph > 7.2) {
                $warnings[] = "pH air terlalu basa ({$ph}).";
                $actions[] = 'Turunkan pH air menuju 6,0–6,5 menggunakan asam sitrat / pH Down agar unsur hara tidak mengendap.';
            } else {
                $actions[] = "pH air ideal ({$ph}): aman langsung digunakan untuk penyiraman dan fertigasi.";
            }
        }

        if (isset($readings['water_ec'])) {
            $ec = $readings['water_ec'];
            if ($ec > 2.6) {
                $warnings[] = "Kepekatan EC air tinggi ({$ec} mS/cm).";
                $actions[] = 'Tambahkan air baku bersih untuk mengencerkan larutan nutrisi hingga di bawah 2,2 mS/cm.';
            } else {
                $actions[] = "EC air terukur {$ec} mS/cm (dalam rentang aman).";
            }
        }

        if (isset($readings['water_tds'])) {
            $tds = $readings['water_tds'];
            if ($tds > 1400) {
                $warnings[] = "Kadar TDS tinggi ({$tds} ppm).";
                $actions[] = 'Encerkan tandon nutrisi dengan air bersih agar akar tanaman tidak stres garam.';
            } else {
                $actions[] = "TDS air terukur {$tds} ppm (aman untuk tanaman).";
            }
        }

        if (isset($readings['dissolved_oxygen']) && $readings['dissolved_oxygen'] < 5.0) {
            $warnings[] = "Oksigen terlarut rendah ({$readings['dissolved_oxygen']} mg/L).";
            $actions[] = 'Nyalakan aerator / sirkulasi pompa pada tandon air untuk menaikkan oksigen terlarut.';
        }

        if (isset($readings['water_turbidity']) && $readings['water_turbidity'] > 25) {
            $warnings[] = "Air terdeteksi keruh ({$readings['water_turbidity']} NTU).";
            $actions[] = 'Bersihkan filter tandon dan endapkan air baku agar selang irigasi tetes tidak tersumbat.';
        }

        if (isset($readings['water_level']) && $readings['water_level'] < 20) {
            $warnings[] = "Ketinggian air tandon menipis ({$readings['water_level']}%).";
            $actions[] = 'Segera isi ulang tandon air sebelum jadwal penyiraman berikutnya berjalan.';
        }

        if ($actions === []) {
            $actions[] = 'Data air terekam dengan baik dan terhubung ke dasbor Monitoring serta Keputusan Cepat.';
        }

        $status = count($warnings) >= 2
            ? 'Segera Tangani'
            : (count($warnings) === 1 ? 'Perlu Penyesuaian' : 'Aman');

        return [
            'status' => $status,
            'warnings' => $warnings,
            'actions' => $actions,
        ];
    }

    public function farmMeasurements(Request $request, Farm $farm): JsonResponse
    {
        Gate::authorize('view', $farm);

        $hours = max(1, min(168, (int) $request->integer('hours', 48)));

        $recent = SensorMeasurement::query()
            ->with(['parameter', 'device:id,device_name,device_code,status'])
            ->where('farm_id', $farm->id)
            ->where('measured_at', '>=', now()->subHours($hours))
            ->orderByDesc('measured_at')
            ->orderByDesc('id')
            ->limit(400)
            ->get();

        $latestPerParameter = $recent->unique('parameter_id')->values()->map(fn (SensorMeasurement $m): array => [
            'id' => $m->id,
            'parameter_code' => $m->parameter->code,
            'parameter_name' => $m->parameter->name,
            'measured_value' => $m->measured_value,
            'unit' => $m->unit,
            'min_normal' => $m->parameter->min_normal,
            'max_normal' => $m->parameter->max_normal,
            'quality_status' => $m->quality_status,
            'measured_at' => $m->measured_at->toIso8601String(),
            'device_name' => $m->device->device_name,
        ]);

        $series = [];
        foreach ($recent->reverse() as $m) {
            $code = $m->parameter->code;
            $series[$code][] = [
                't' => $m->measured_at->toIso8601String(),
                'v' => $m->measured_value,
            ];
        }

        return response()->json([
            'data' => [
                'farm_id' => $farm->id,
                'window_hours' => $hours,
                'latest' => $latestPerParameter,
                'series' => $series,
            ],
        ]);
    }

    public function deviceMeasurements(Request $request, Device $device): JsonResponse
    {
        Gate::authorize('view', $device->farm);

        $measurements = $device->measurements()
            ->with('parameter')
            ->orderByDesc('measured_at')
            ->orderByDesc('id')
            ->limit(100)
            ->get();

        return response()->json(['data' => $measurements]);
    }

    /**
     * Combined device inspector: normalized sensor records + raw incoming JSON payloads.
     */
    public function deviceRecords(Request $request, Device $device): JsonResponse
    {
        Gate::authorize('view', $device->farm);

        $limit = max(20, min(500, (int) $request->integer('limit', 200)));

        $device->load(['farm:id,name', 'plot:id,name', 'deviceType:id,code,name']);

        $measurements = $device->measurements()
            ->with('parameter:id,code,name,unit,min_normal,max_normal')
            ->orderByDesc('measured_at')
            ->orderByDesc('id')
            ->limit($limit)
            ->get()
            ->map(fn (SensorMeasurement $m): array => [
                'id' => $m->id,
                'parameter_code' => $m->parameter?->code,
                'parameter_name' => $m->parameter?->name ?? 'Parameter',
                'measured_value' => (float) $m->measured_value,
                'unit' => $m->unit,
                'quality_status' => $m->quality_status,
                'measured_at' => $m->measured_at?->toIso8601String(),
                'received_at' => $m->received_at?->toIso8601String(),
            ]);

        $rawPayloads = $device->rawPayloads()
            ->orderByDesc('received_at')
            ->orderByDesc('id')
            ->limit(min(150, $limit))
            ->get()
            ->map(fn ($raw): array => [
                'id' => $raw->id,
                'event_id' => $raw->event_id,
                'processing_status' => $raw->processing_status,
                'error_message' => $raw->error_message,
                'payload' => $raw->payload,
                'received_at' => $raw->received_at?->toIso8601String(),
            ]);

        return response()->json([
            'data' => [
                'device' => [
                    'id' => $device->id,
                    'device_code' => $device->device_code,
                    'device_name' => $device->device_name,
                    'status' => $device->status,
                    'connectivity_type' => $device->connectivity_type,
                    'farm_name' => $device->farm?->name,
                    'plot_name' => $device->plot?->name,
                    'device_type' => $device->deviceType?->name,
                    'last_seen_at' => $device->last_seen_at?->toIso8601String(),
                    'edge_decision' => $device->metadata['last_edge_payload'] ?? null,
                    'ingest_endpoint' => url("/api/v1/iot/devices/{$device->device_code}/ingest"),
                ],
                'summary' => [
                    'total_measurements' => $device->measurements()->count(),
                    'total_raw_payloads' => $device->rawPayloads()->count(),
                ],
                'measurements' => $measurements,
                'raw_payloads' => $rawPayloads,
            ],
        ]);
    }

    /**
     * Export device sensor records & raw payloads as Excel (.xls) or CSV (.csv).
     */
    public function exportDeviceData(Request $request, Device $device): Response
    {
        Gate::authorize('view', $device->farm);

        $format = strtolower((string) $request->query('format', 'xls'));
        $dataset = strtolower((string) $request->query('dataset', 'all'));
        $safeCode = preg_replace('/[^A-Za-z0-9_-]/', '_', $device->device_code) ?: 'device';
        $dateStamp = now()->format('Y-m-d_His');

        $measurements = $device->measurements()
            ->with('parameter:id,code,name,unit')
            ->orderByDesc('measured_at')
            ->orderByDesc('id')
            ->limit(1000)
            ->get();

        $rawPayloads = $device->rawPayloads()
            ->orderByDesc('received_at')
            ->orderByDesc('id')
            ->limit(500)
            ->get();

        if ($format === 'csv') {
            $lines = ["\xEF\xBB\xBF"]; // UTF-8 BOM so Microsoft Excel opens Indonesian characters cleanly
            if ($dataset === 'raw') {
                $lines[] = 'Waktu Diterima,Status Proses,Event ID,Data Mentah (JSON)';
                foreach ($rawPayloads as $raw) {
                    $json = str_replace('"', '""', (string) json_encode($raw->payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
                    $lines[] = sprintf(
                        '"%s","%s","%s","%s"',
                        $raw->received_at?->format('Y-m-d H:i:s') ?? '',
                        $raw->processing_status,
                        $raw->event_id ?? '',
                        $json,
                    );
                }
            } else {
                $lines[] = 'Waktu Ukur,Kode Perangkat,Nama Perangkat,Kode Parameter,Parameter,Nilai,Satuan,Status Kualitas';
                foreach ($measurements as $m) {
                    $lines[] = sprintf(
                        '"%s","%s","%s","%s","%s",%s,"%s","%s"',
                        $m->measured_at?->format('Y-m-d H:i:s') ?? '',
                        $device->device_code,
                        str_replace('"', '""', $device->device_name),
                        $m->parameter?->code ?? '',
                        str_replace('"', '""', $m->parameter?->name ?? ''),
                        $m->measured_value,
                        str_replace('"', '""', $m->unit ?? ''),
                        $m->quality_status,
                    );
                }
            }

            $filename = "agronex-{$safeCode}-{$dataset}-{$dateStamp}.csv";

            return response(implode("\r\n", $lines), 200, [
                'Content-Type' => 'text/csv; charset=UTF-8',
                'Content-Disposition' => "attachment; filename=\"{$filename}\"",
            ]);
        }

        // Excel-native .xls (HTML table with UTF-8 meta — opens cleanly in Microsoft Excel & LibreOffice Calc)
        $esc = static fn (?string $val): string => htmlspecialchars((string) $val, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');

        $html = '<!DOCTYPE html><html><head><meta charset="UTF-8"><style>'
            .'body{font-family:Calibri,Arial,sans-serif;font-size:11pt;}'
            .'table{border-collapse:collapse;width:100%;margin-bottom:20px;}'
            .'th{background:#166534;color:#ffffff;font-weight:bold;border:1px solid #cbd5e1;padding:6px;text-align:left;}'
            .'td{border:1px solid #cbd5e1;padding:5px;vertical-align:top;}'
            .'h2{color:#14532d;margin:12px 0 6px;}'
            .'</style></head><body>';

        $html .= '<h2>APP AGRONEX — Laporan Rekaman Perangkat '.$esc($device->device_name).' ('.$esc($device->device_code).')</h2>';
        $html .= '<p>Diekspor pada: '.$esc(now()->format('Y-m-d H:i:s')).' WIB · Total Rekaman: '.$measurements->count().' · Total Paket Mentah: '.$rawPayloads->count().'</p>';

        if ($dataset !== 'raw') {
            $html .= '<h2>1. Rekaman Data Sensor Terolah</h2>';
            $html .= '<table><thead><tr><th>No</th><th>Waktu Ukur</th><th>Parameter</th><th>Kode</th><th>Nilai</th><th>Satuan</th><th>Status</th></tr></thead><tbody>';
            foreach ($measurements as $idx => $m) {
                $html .= '<tr>'
                    .'<td>'.($idx + 1).'</td>'
                    .'<td>'.$esc($m->measured_at?->format('Y-m-d H:i:s')).'</td>'
                    .'<td>'.$esc($m->parameter?->name).'</td>'
                    .'<td>'.$esc($m->parameter?->code).'</td>'
                    .'<td>'.$esc((string) $m->measured_value).'</td>'
                    .'<td>'.$esc($m->unit).'</td>'
                    .'<td>'.$esc($m->quality_status === 'warning' ? 'Perlu Cek' : 'Normal').'</td>'
                    .'</tr>';
            }
            if ($measurements->isEmpty()) {
                $html .= '<tr><td colspan="7">Belum ada rekaman sensor terolah.</td></tr>';
            }
            $html .= '</tbody></table>';
        }

        if ($dataset !== 'measurements') {
            $html .= '<h2>2. Data Mentah Masuk (Raw JSON Payload)</h2>';
            $html .= '<table><thead><tr><th>No</th><th>Waktu Diterima</th><th>Status Proses</th><th>Event ID</th><th>Data Mentah (JSON)</th></tr></thead><tbody>';
            foreach ($rawPayloads as $idx => $raw) {
                $html .= '<tr>'
                    .'<td>'.($idx + 1).'</td>'
                    .'<td>'.$esc($raw->received_at?->format('Y-m-d H:i:s')).'</td>'
                    .'<td>'.$esc($raw->processing_status).'</td>'
                    .'<td>'.$esc($raw->event_id ?? '-').'</td>'
                    .'<td>'.$esc((string) json_encode($raw->payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)).'</td>'
                    .'</tr>';
            }
            if ($rawPayloads->isEmpty()) {
                $html .= '<tr><td colspan="5">Belum ada paket data mentah yang diterima.</td></tr>';
            }
            $html .= '</tbody></table>';
        }

        $html .= '</body></html>';

        $filename = "agronex-{$safeCode}-{$dateStamp}.xls";

        return response("\xEF\xBB\xBF".$html, 200, [
            'Content-Type' => 'application/vnd.ms-excel; charset=UTF-8',
            'Content-Disposition' => "attachment; filename=\"{$filename}\"",
        ]);
    }
}
