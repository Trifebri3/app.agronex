<?php

namespace App\Services\Sync;

use App\Enums\ActivityType;
use App\Enums\GrowthStage;
use App\Enums\PlantCondition;
use App\Models\CropCycle;
use App\Models\CropObservation;
use App\Models\Farm;
use App\Models\FarmActivity;
use App\Models\User;
use App\Services\Crop\CropCycleService;
use App\Services\Farm\FarmService;
use App\Services\IAM\AuditLogService;
use App\Services\IAM\RbacService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class OfflineSyncService
{
    /**
     * Allowed offline-captured entity types. Device/actuator commands are permanently excluded.
     *
     * @var array<int, string>
     */
    public const ALLOWED_ENTITY_TYPES = [
        'farm_activity',
        'crop_observation',
    ];

    public function __construct(
        public RbacService $rbac,
        public FarmService $farmService,
        public CropCycleService $cropCycleService,
        public AuditLogService $auditLog,
    ) {}

    /**
     * Process an idempotent batch of offline-captured PWA field records.
     *
     * @param  array<int, array<string, mixed>>  $items
     * @return array<int, array<string, mixed>>
     */
    public function processBatch(User $user, array $items, Request $request): array
    {
        $results = [];

        foreach ($items as $item) {
            $clientUuid = (string) ($item['client_uuid'] ?? '');
            $entityType = (string) ($item['entity_type'] ?? '');
            $farmId = (string) ($item['farm_id'] ?? '');
            $payload = is_array($item['payload'] ?? null) ? $item['payload'] : [];

            if (! in_array($entityType, self::ALLOWED_ENTITY_TYPES, true)) {
                $results[] = [
                    'client_uuid' => $clientUuid,
                    'entity_type' => $entityType,
                    'status' => 'rejected',
                    'reason' => 'Jenis entitas offline tidak didukung atau tidak aman. Perintah aktuator/perangkat real-time tidak boleh diantrekan secara offline.',
                ];

                continue;
            }

            $farm = Farm::query()->find($farmId);
            if ($farm === null) {
                $results[] = [
                    'client_uuid' => $clientUuid,
                    'entity_type' => $entityType,
                    'status' => 'rejected',
                    'reason' => 'Lahan tujuan tidak ditemukan.',
                ];

                continue;
            }

            if ($entityType === 'farm_activity') {
                $results[] = $this->syncFarmActivity($user, $farm, $clientUuid, $payload, $request);

                continue;
            }

            $results[] = $this->syncCropObservation($user, $farm, $clientUuid, $payload, $request);
        }

        $this->auditLog->record(
            action: 'sync.batch_processed',
            entityType: 'sync_batch',
            user: $user,
            metadata: [
                'total_items' => count($items),
                'synced_count' => count(array_filter($results, static fn (array $r): bool => $r['status'] === 'synced')),
                'duplicate_count' => count(array_filter($results, static fn (array $r): bool => $r['status'] === 'duplicate')),
                'rejected_count' => count(array_filter($results, static fn (array $r): bool => $r['status'] === 'rejected')),
            ],
            request: $request,
        );

        return $results;
    }

    /**
     * @param  array<string, mixed>  $payload
     * @return array<string, mixed>
     */
    protected function syncFarmActivity(
        User $user,
        Farm $farm,
        string $clientUuid,
        array $payload,
        Request $request,
    ): array {
        if (! $this->rbac->userHasFarmPermission($user, $farm, 'activities.create')) {
            return [
                'client_uuid' => $clientUuid,
                'entity_type' => 'farm_activity',
                'status' => 'rejected',
                'reason' => 'Anda tidak memiliki izin untuk mencatat aktivitas pada lahan ini.',
            ];
        }

        $existing = FarmActivity::query()->where('client_uuid', $clientUuid)->first();
        if ($existing !== null) {
            return [
                'client_uuid' => $clientUuid,
                'entity_type' => 'farm_activity',
                'status' => 'duplicate',
                'server_id' => $existing->id,
            ];
        }

        $validator = Validator::make($payload, [
            'activity_type' => ['required', Rule::enum(ActivityType::class)],
            'activity_date' => ['required', 'date'],
            'description' => ['required', 'string', 'max:2000'],
            'plot_id' => ['nullable', 'string'],
            'bed_id' => ['nullable', 'string'],
            'crop_cycle_id' => ['nullable', 'string'],
            'quantity' => ['nullable', 'numeric', 'min:0'],
            'unit' => ['nullable', 'string', 'max:32'],
            'input_details' => ['nullable', 'array'],
        ]);

        if ($validator->fails()) {
            return [
                'client_uuid' => $clientUuid,
                'entity_type' => 'farm_activity',
                'status' => 'rejected',
                'reason' => $validator->errors()->first(),
            ];
        }

        try {
            $activity = $this->farmService->logActivity(
                farm: $farm,
                actor: $user,
                data: array_merge($validator->validated(), [
                    'client_uuid' => $clientUuid,
                    'recorded_offline' => true,
                ]),
                request: $request,
            );

            return [
                'client_uuid' => $clientUuid,
                'entity_type' => 'farm_activity',
                'status' => 'synced',
                'server_id' => $activity->id,
            ];
        } catch (ValidationException $e) {
            return [
                'client_uuid' => $clientUuid,
                'entity_type' => 'farm_activity',
                'status' => 'rejected',
                'reason' => $e->getMessage(),
            ];
        }
    }

    /**
     * @param  array<string, mixed>  $payload
     * @return array<string, mixed>
     */
    protected function syncCropObservation(
        User $user,
        Farm $farm,
        string $clientUuid,
        array $payload,
        Request $request,
    ): array {
        if (! $this->rbac->userHasFarmPermission($user, $farm, 'observations.create')) {
            return [
                'client_uuid' => $clientUuid,
                'entity_type' => 'crop_observation',
                'status' => 'rejected',
                'reason' => 'Anda tidak memiliki izin untuk mencatat observasi tanaman pada lahan ini.',
            ];
        }

        $existing = CropObservation::query()->where('client_uuid', $clientUuid)->first();
        if ($existing !== null) {
            return [
                'client_uuid' => $clientUuid,
                'entity_type' => 'crop_observation',
                'status' => 'duplicate',
                'server_id' => $existing->id,
            ];
        }

        $validator = Validator::make($payload, [
            'crop_cycle_id' => ['required', 'string'],
            'observation_date' => ['required', 'date'],
            'observed_stage' => ['required', Rule::enum(GrowthStage::class)],
            'plant_condition' => ['nullable', Rule::enum(PlantCondition::class)],
            'symptoms' => ['nullable', 'array'],
            'symptoms.*' => ['string', 'max:120'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'sync_cycle_stage' => ['nullable', 'boolean'],
        ]);

        if ($validator->fails()) {
            return [
                'client_uuid' => $clientUuid,
                'entity_type' => 'crop_observation',
                'status' => 'rejected',
                'reason' => $validator->errors()->first(),
            ];
        }

        $validated = $validator->validated();
        $cycle = CropCycle::query()
            ->where('id', $validated['crop_cycle_id'])
            ->where('farm_id', $farm->id)
            ->first();

        if ($cycle === null) {
            return [
                'client_uuid' => $clientUuid,
                'entity_type' => 'crop_observation',
                'status' => 'rejected',
                'reason' => 'Siklus tanam tujuan bukan bagian dari lahan yang ditentukan.',
            ];
        }

        $observation = $this->cropCycleService->recordObservation(
            cropCycle: $cycle,
            actor: $user,
            data: array_merge($validated, [
                'client_uuid' => $clientUuid,
                'recorded_offline' => true,
            ]),
            request: $request,
        );

        return [
            'client_uuid' => $clientUuid,
            'entity_type' => 'crop_observation',
            'status' => 'synced',
            'server_id' => $observation->id,
        ];
    }
}
