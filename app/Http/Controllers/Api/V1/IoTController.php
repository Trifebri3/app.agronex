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
            ->withCount('measurements')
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

    public function farmMeasurements(Request $request, Farm $farm): JsonResponse
    {
        Gate::authorize('view', $farm);

        $hours = max(1, min(168, (int) $request->integer('hours', 48)));

        $recent = SensorMeasurement::query()
            ->with(['parameter', 'device:id,device_name,device_code,status'])
            ->where('farm_id', $farm->id)
            ->where('measured_at', '>=', now()->subHours($hours))
            ->orderByDesc('measured_at')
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
            ->limit(100)
            ->get();

        return response()->json(['data' => $measurements]);
    }
}
