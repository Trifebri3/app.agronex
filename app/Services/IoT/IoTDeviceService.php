<?php

namespace App\Services\IoT;

use App\Models\Device;
use App\Models\DeviceCredential;
use App\Models\DeviceHealthLog;
use App\Models\DeviceRawPayload;
use App\Models\Farm;
use App\Models\Plot;
use App\Models\SensorMeasurement;
use App\Models\SensorParameter;
use App\Models\User;
use App\Services\IAM\AuditLogService;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class IoTDeviceService
{
    public function __construct(public AuditLogService $auditLog) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{device: Device, plain_token: string}
     *
     * @throws ValidationException
     */
    public function registerDevice(Farm $farm, User $actor, array $data, Request $request): array
    {
        if (! empty($data['plot_id'])) {
            $validPlot = Plot::query()
                ->where('id', $data['plot_id'])
                ->where('farm_id', $farm->id)
                ->exists();

            if (! $validPlot) {
                throw ValidationException::withMessages([
                    'plot_id' => ['Plot yang dipilih bukan bagian dari lahan ini.'],
                ]);
            }
        }

        return DB::transaction(function () use ($farm, $actor, $data, $request): array {
            $device = Device::query()->create([
                'farm_id' => $farm->id,
                'plot_id' => $data['plot_id'] ?? null,
                'device_type_id' => $data['device_type_id'],
                'device_code' => strtoupper(trim((string) $data['device_code'])),
                'device_name' => $data['device_name'],
                'hardware_version' => $data['hardware_version'] ?? 'v1.0',
                'firmware_version' => $data['firmware_version'] ?? '1.0.0',
                'connectivity_type' => $data['connectivity_type'] ?? 'wifi_mqtt',
                'status' => 'offline',
                'metadata' => $data['metadata'] ?? null,
            ]);

            $plainToken = 'trx_dev_'.Str::random(40);

            DeviceCredential::query()->create([
                'device_id' => $device->id,
                'credential_hash' => hash('sha256', $plainToken),
                'credential_type' => 'api_token',
            ]);

            $this->auditLog->record(
                action: 'iot.device_registered',
                entityType: 'device',
                entityId: $device->id,
                user: $actor,
                organizationId: $farm->organization_id,
                farmId: $farm->id,
                metadata: ['device_code' => $device->device_code],
                request: $request,
            );

            return [
                'device' => $device->load(['deviceType', 'plot']),
                'plain_token' => $plainToken,
            ];
        });
    }

    public function rotateCredential(Device $device, User $actor, Request $request): string
    {
        return DB::transaction(function () use ($device, $actor, $request): string {
            DeviceCredential::query()
                ->where('device_id', $device->id)
                ->whereNull('revoked_at')
                ->update(['revoked_at' => now()]);

            $plainToken = 'trx_dev_'.Str::random(40);

            DeviceCredential::query()->create([
                'device_id' => $device->id,
                'credential_hash' => hash('sha256', $plainToken),
                'credential_type' => 'api_token',
            ]);

            $this->auditLog->record(
                action: 'iot.credential_rotated',
                entityType: 'device',
                entityId: $device->id,
                user: $actor,
                organizationId: $device->farm->organization_id,
                farmId: $device->farm_id,
                metadata: ['device_code' => $device->device_code],
                request: $request,
            );

            return $plainToken;
        });
    }

    public function authenticateDeviceToken(string $plainToken): ?Device
    {
        $hash = hash('sha256', trim($plainToken));

        $credential = DeviceCredential::query()
            ->with('device')
            ->where('credential_hash', $hash)
            ->whereNull('revoked_at')
            ->where(function ($q): void {
                $q->whereNull('expires_at')->orWhere('expires_at', '>', now());
            })
            ->first();

        return $credential?->device;
    }

    /**
     * Ingest raw telemetry payload and store normalized sensor measurements separately.
     *
     * @param  array<string, mixed>  $payload
     * @return array{status: string, raw_payload_id: string, measurements_saved: int, ignored_keys: array<int, string>}
     */
    public function ingestTelemetry(Device $device, array $payload): array
    {
        $eventId = ! empty($payload['event_id']) ? (string) $payload['event_id'] : null;

        if ($eventId !== null) {
            $duplicate = DeviceRawPayload::query()->where('event_id', $eventId)->first();
            if ($duplicate !== null) {
                return [
                    'status' => 'duplicate',
                    'raw_payload_id' => $duplicate->id,
                    'measurements_saved' => 0,
                    'ignored_keys' => [],
                ];
            }
        }

        return DB::transaction(function () use ($device, $payload, $eventId): array {
            $measuredAt = ! empty($payload['measured_at'])
                ? Carbon::parse((string) $payload['measured_at'])
                : now();

            $raw = DeviceRawPayload::query()->create([
                'device_id' => $device->id,
                'event_id' => $eventId,
                'payload' => $payload,
                'received_at' => now(),
                'processing_status' => 'processed',
            ]);

            $readings = is_array($payload['readings'] ?? null) ? $payload['readings'] : [];
            $paramsByCode = SensorParameter::query()
                ->whereIn('code', array_keys($readings))
                ->get()
                ->keyBy('code');

            $saved = 0;
            $ignored = [];

            foreach ($readings as $code => $value) {
                if (! is_numeric($value) || ! $paramsByCode->has($code)) {
                    $ignored[] = (string) $code;

                    continue;
                }

                /** @var SensorParameter $param */
                $param = $paramsByCode->get($code);
                $numericValue = (float) $value;

                $quality = 'valid';
                if (
                    ($param->min_normal !== null && $numericValue < $param->min_normal)
                    || ($param->max_normal !== null && $numericValue > $param->max_normal)
                ) {
                    $quality = 'warning';
                }

                SensorMeasurement::query()->create([
                    'device_id' => $device->id,
                    'parameter_id' => $param->id,
                    'farm_id' => $device->farm_id,
                    'plot_id' => $device->plot_id,
                    'raw_payload_id' => $raw->id,
                    'measured_value' => $numericValue,
                    'unit' => $param->unit,
                    'measured_at' => $measuredAt,
                    'received_at' => now(),
                    'quality_status' => $quality,
                ]);
                $saved++;
            }

            if (isset($payload['battery_level']) || isset($payload['signal_strength']) || isset($payload['uptime_seconds'])) {
                $battery = isset($payload['battery_level']) ? (float) $payload['battery_level'] : null;
                $healthStatus = ($battery !== null && $battery < 20) ? 'low_battery' : 'healthy';

                DeviceHealthLog::query()->create([
                    'device_id' => $device->id,
                    'battery_level' => $battery,
                    'signal_strength' => isset($payload['signal_strength']) ? (int) $payload['signal_strength'] : null,
                    'uptime_seconds' => isset($payload['uptime_seconds']) ? (int) $payload['uptime_seconds'] : null,
                    'health_status' => $healthStatus,
                    'recorded_at' => now(),
                ]);
            }

            $device->update([
                'status' => 'online',
                'last_seen_at' => now(),
            ]);

            if ($saved === 0 && count($readings) > 0) {
                $raw->update([
                    'processing_status' => 'partial',
                    'error_message' => 'Tidak ada parameter sensor yang cocok dengan katalog parameter.',
                ]);
            }

            return [
                'status' => 'processed',
                'raw_payload_id' => $raw->id,
                'measurements_saved' => $saved,
                'ignored_keys' => $ignored,
            ];
        });
    }
}
