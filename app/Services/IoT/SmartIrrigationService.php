<?php

namespace App\Services\IoT;

use App\Models\DeviceCommand;
use App\Models\Farm;
use App\Models\IrrigationEvent;
use App\Models\IrrigationSchedule;
use App\Models\IrrigationSystem;
use App\Models\IrrigationZone;
use App\Models\User;
use App\Services\IAM\AuditLogService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class SmartIrrigationService
{
    public function __construct(public AuditLogService $auditLog) {}

    /**
     * @param  array<string, mixed>  $data
     */
    public function createSystem(Farm $farm, User $actor, array $data, Request $request): IrrigationSystem
    {
        $system = IrrigationSystem::query()->create([
            'farm_id' => $farm->id,
            'plot_id' => $data['plot_id'] ?? null,
            'device_id' => $data['device_id'] ?? null,
            'name' => $data['name'],
            'irrigation_type' => $data['irrigation_type'] ?? 'drip_irrigation',
            'status' => 'standby',
            'max_duration_seconds' => (int) ($data['max_duration_seconds'] ?? 1800),
            'manual_override_enabled' => (bool) ($data['manual_override_enabled'] ?? true),
            'safety_limits' => $data['safety_limits'] ?? [
                'max_ec_ms_cm' => 3.0,
                'min_water_ph' => 5.0,
                'max_water_ph' => 7.5,
            ],
        ]);

        // Buat 1 zona default otomatis agar sistem langsung siap digunakan
        IrrigationZone::query()->create([
            'irrigation_system_id' => $system->id,
            'name' => $data['default_zone_name'] ?? 'Zona Utama 1',
            'status' => 'idle',
        ]);

        $this->auditLog->record(
            action: 'irrigation.system_created',
            entityType: 'irrigation_system',
            entityId: $system->id,
            user: $actor,
            organizationId: $farm->organization_id,
            farmId: $farm->id,
            metadata: ['name' => $system->name, 'type' => $system->irrigation_type],
            request: $request,
        );

        return $system->load(['zones.schedules', 'device', 'plot']);
    }

    /**
     * @param  array<string, mixed>  $data
     *
     * @throws ValidationException
     */
    public function createSchedule(IrrigationZone $zone, User $actor, array $data, Request $request): IrrigationSchedule
    {
        $system = $zone->system;
        $duration = (int) $data['duration_seconds'];

        if ($duration > $system->max_duration_seconds) {
            throw ValidationException::withMessages([
                'duration_seconds' => [
                    "Durasi melebihi batas keselamatan sistem ({$system->max_duration_seconds} detik).",
                ],
            ]);
        }

        $schedule = $zone->schedules()->create([
            'name' => $data['name'],
            'schedule_type' => $data['schedule_type'],
            'start_time' => $data['start_time'] ?? null,
            'days_of_week' => $data['days_of_week'] ?? ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'],
            'duration_seconds' => $duration,
            'enabled' => (bool) ($data['enabled'] ?? true),
            'conditions' => $data['conditions'] ?? null,
            'fertigation_recipe' => $data['fertigation_recipe'] ?? null,
        ]);

        $this->auditLog->record(
            action: 'irrigation.schedule_created',
            entityType: 'irrigation_schedule',
            entityId: $schedule->id,
            user: $actor,
            organizationId: $system->farm->organization_id,
            farmId: $system->farm_id,
            metadata: ['schedule_type' => $schedule->schedule_type, 'duration_seconds' => $duration],
            request: $request,
        );

        return $schedule;
    }

    /**
     * Trigger a safe manual irrigation or fertigation command with fail-safe duration enforcement.
     *
     * @param  array<string, mixed>  $data
     *
     * @throws ValidationException
     */
    public function triggerManualAction(IrrigationZone $zone, User $actor, array $data, Request $request): IrrigationEvent
    {
        $system = $zone->system;

        if (! $system->manual_override_enabled) {
            throw ValidationException::withMessages([
                'zone' => ['Kontrol manual override sedang dinonaktifkan pada sistem ini.'],
            ]);
        }

        $duration = (int) ($data['duration_seconds'] ?? 300);
        if ($duration < 10 || $duration > $system->max_duration_seconds) {
            throw ValidationException::withMessages([
                'duration_seconds' => [
                    "Durasi harus antara 10 hingga {$system->max_duration_seconds} detik sesuai batas keselamatan.",
                ],
            ]);
        }

        $actionMode = (string) ($data['action_mode'] ?? 'irrigation');
        $targetDeviceId = $zone->valve_device_id ?? $system->device_id;

        return DB::transaction(function () use ($zone, $system, $actor, $duration, $actionMode, $targetDeviceId, $data, $request): IrrigationEvent {
            $command = null;
            if ($targetDeviceId !== null) {
                $command = DeviceCommand::query()->create([
                    'device_id' => $targetDeviceId,
                    'farm_id' => $system->farm_id,
                    'command_type' => $actionMode === 'fertigation' ? 'start_fertigation' : 'start_irrigation',
                    'parameters' => [
                        'zone_id' => $zone->id,
                        'duration_seconds' => $duration,
                        'fertigation_details' => $data['fertigation_details'] ?? null,
                    ],
                    'requested_by' => $actor->id,
                    'status' => 'queued',
                    'requested_at' => now(),
                ]);
            }

            $event = IrrigationEvent::query()->create([
                'zone_id' => $zone->id,
                'device_command_id' => $command?->id,
                'triggered_by' => 'manual',
                'triggered_by_user_id' => $actor->id,
                'action_mode' => $actionMode,
                'start_time' => now(),
                'planned_duration_seconds' => $duration,
                'fertigation_details' => $data['fertigation_details'] ?? null,
                'status' => 'running',
                'notes' => $data['notes'] ?? null,
            ]);

            $zone->update(['status' => $actionMode === 'fertigation' ? 'fertigating' : 'watering']);
            $system->update(['status' => 'running']);

            $this->auditLog->record(
                action: $actionMode === 'fertigation' ? 'irrigation.fertigation_started' : 'irrigation.manual_started',
                entityType: 'irrigation_event',
                entityId: $event->id,
                user: $actor,
                organizationId: $system->farm->organization_id,
                farmId: $system->farm_id,
                metadata: [
                    'zone_id' => $zone->id,
                    'duration_seconds' => $duration,
                    'device_command_id' => $command?->id,
                ],
                request: $request,
            );

            return $event->load(['deviceCommand', 'triggeredByUser']);
        });
    }

    public function stopZone(IrrigationZone $zone, User $actor, Request $request): void
    {
        $system = $zone->system;
        $targetDeviceId = $zone->valve_device_id ?? $system->device_id;

        DB::transaction(function () use ($zone, $system, $actor, $targetDeviceId, $request): void {
            if ($targetDeviceId !== null) {
                DeviceCommand::query()->create([
                    'device_id' => $targetDeviceId,
                    'farm_id' => $system->farm_id,
                    'command_type' => 'emergency_stop',
                    'parameters' => ['zone_id' => $zone->id],
                    'requested_by' => $actor->id,
                    'status' => 'queued',
                    'requested_at' => now(),
                ]);
            }

            $zone->events()
                ->where('status', 'running')
                ->update([
                    'status' => 'stopped',
                    'end_time' => now(),
                ]);

            $zone->update(['status' => 'idle']);

            $anyOtherRunning = $system->zones()->where('status', '!=', 'idle')->exists();
            if (! $anyOtherRunning) {
                $system->update(['status' => 'standby']);
            }

            $this->auditLog->record(
                action: 'irrigation.stopped',
                entityType: 'irrigation_zone',
                entityId: $zone->id,
                user: $actor,
                organizationId: $system->farm->organization_id,
                farmId: $system->farm_id,
                request: $request,
            );
        });
    }
}
