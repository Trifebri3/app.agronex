<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Farm;
use App\Models\IrrigationEvent;
use App\Models\IrrigationSchedule;
use App\Models\IrrigationSystem;
use App\Models\IrrigationZone;
use App\Services\IAM\RbacService;
use App\Services\IoT\SmartIrrigationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

class AutomationController extends Controller
{
    public function __construct(
        public SmartIrrigationService $irrigationService,
        public RbacService $rbac,
    ) {}

    public function systems(Request $request): JsonResponse
    {
        $farmIds = $this->rbac->accessibleFarmIds($request->user());

        $query = IrrigationSystem::query()
            ->whereIn('farm_id', $farmIds)
            ->with([
                'farm:id,name',
                'plot:id,name',
                'device:id,device_name,device_code,status',
                'zones.schedules',
                'zones.events' => fn ($q) => $q->with('triggeredByUser:id,name')->orderByDesc('start_time')->limit(5),
            ])
            ->orderBy('name');

        if ($request->filled('farm_id')) {
            $query->where('farm_id', (string) $request->string('farm_id'));
        }

        return response()->json(['data' => $query->get()]);
    }

    public function storeSystem(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'farm_id' => ['required', 'string', 'exists:farms,id'],
            'plot_id' => ['nullable', 'string', 'exists:plots,id'],
            'device_id' => ['nullable', 'string', 'exists:devices,id'],
            'name' => ['required', 'string', 'max:140'],
            'irrigation_type' => ['required', 'string', Rule::in(['drip_irrigation', 'sprinkler', 'fertigation_mixer', 'smart_pump'])],
            'max_duration_seconds' => ['nullable', 'integer', 'min:30', 'max:7200'],
            'manual_override_enabled' => ['nullable', 'boolean'],
            'default_zone_name' => ['nullable', 'string', 'max:120'],
        ]);

        $farm = Farm::query()->findOrFail($validated['farm_id']);
        Gate::authorize('update', $farm);

        $system = $this->irrigationService->createSystem($farm, $request->user(), $validated, $request);

        return response()->json([
            'message' => 'Sistem otomasi irigasi/fertigasi berhasil dibuat.',
            'data' => $system,
        ], 201);
    }

    public function storeZone(Request $request, IrrigationSystem $system): JsonResponse
    {
        Gate::authorize('update', $system->farm);

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'valve_device_id' => ['nullable', 'string', 'exists:devices,id'],
            'area' => ['nullable', 'numeric', 'min:0'],
            'crop_cycle_id' => ['nullable', 'string', 'exists:crop_cycles,id'],
        ]);

        $zone = $system->zones()->create(array_merge($validated, ['status' => 'idle']));

        return response()->json([
            'message' => 'Zona irigasi/fertigasi berhasil ditambahkan.',
            'data' => $zone,
        ], 201);
    }

    public function storeSchedule(Request $request, IrrigationZone $zone): JsonResponse
    {
        Gate::authorize('update', $zone->system->farm);

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:140'],
            'schedule_type' => ['required', 'string', Rule::in(['time_based', 'sensor_threshold', 'fertigation_mix'])],
            'start_time' => ['nullable', 'string', 'max:10'],
            'days_of_week' => ['nullable', 'array'],
            'duration_seconds' => ['required', 'integer', 'min:10', 'max:7200'],
            'enabled' => ['nullable', 'boolean'],
            'conditions' => ['nullable', 'array'],
            'fertigation_recipe' => ['nullable', 'array'],
        ]);

        $schedule = $this->irrigationService->createSchedule($zone, $request->user(), $validated, $request);

        return response()->json([
            'message' => 'Jadwal/aturan otomasi berhasil disimpan.',
            'data' => $schedule,
        ], 201);
    }

    public function toggleSchedule(IrrigationSchedule $schedule): JsonResponse
    {
        Gate::authorize('update', $schedule->zone->system->farm);

        $schedule->update(['enabled' => ! $schedule->enabled]);

        return response()->json([
            'message' => $schedule->enabled ? 'Jadwal otomasi diaktifkan.' : 'Jadwal otomasi dinonaktifkan.',
            'data' => $schedule,
        ]);
    }

    public function triggerZone(Request $request, IrrigationZone $zone): JsonResponse
    {
        Gate::authorize('logActivity', $zone->system->farm);

        $validated = $request->validate([
            'action_mode' => ['required', 'string', Rule::in(['irrigation', 'fertigation'])],
            'duration_seconds' => ['required', 'integer', 'min:10', 'max:7200'],
            'fertigation_details' => ['nullable', 'array'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $event = $this->irrigationService->triggerManualAction($zone, $request->user(), $validated, $request);

        return response()->json([
            'message' => $validated['action_mode'] === 'fertigation'
                ? 'Perintah pencampuran pupuk / fertigasi berhasil dijalankan.'
                : 'Perintah penyiraman manual berhasil dijalankan.',
            'data' => $event,
        ], 201);
    }

    public function stopZone(Request $request, IrrigationZone $zone): JsonResponse
    {
        Gate::authorize('logActivity', $zone->system->farm);

        $this->irrigationService->stopZone($zone, $request->user(), $request);

        return response()->json([
            'message' => 'Penghentian darurat / stop zona berhasil dikirim.',
        ]);
    }

    public function events(Request $request): JsonResponse
    {
        $farmIds = $this->rbac->accessibleFarmIds($request->user());

        $events = IrrigationEvent::query()
            ->whereHas('zone.system', fn ($q) => $q->whereIn('farm_id', $farmIds))
            ->with(['zone.system.farm:id,name', 'triggeredByUser:id,name', 'deviceCommand'])
            ->orderByDesc('start_time')
            ->limit(50)
            ->get();

        return response()->json(['data' => $events]);
    }
}
