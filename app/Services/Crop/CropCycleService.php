<?php

namespace App\Services\Crop;

use App\Enums\CropCycleStatus;
use App\Enums\GrowthStage;
use App\Models\Bed;
use App\Models\CropCycle;
use App\Models\CropObservation;
use App\Models\CropPhoto;
use App\Models\CropVariety;
use App\Models\Farm;
use App\Models\MediaFile;
use App\Models\Plot;
use App\Models\User;
use App\Services\IAM\AuditLogService;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class CropCycleService
{
    public function __construct(public AuditLogService $auditLog) {}

    /**
     * Start a new crop cycle after validating farm/plot/bed/variety integrity.
     *
     * @param  array<string, mixed>  $data
     *
     * @throws ValidationException
     */
    public function create(Farm $farm, User $actor, array $data, Request $request): CropCycle
    {
        $plot = Plot::query()
            ->where('id', $data['plot_id'])
            ->where('farm_id', $farm->id)
            ->first();

        if ($plot === null) {
            throw ValidationException::withMessages([
                'plot_id' => ['Plot yang dipilih bukan bagian dari lahan tersebut.'],
            ]);
        }

        if (! empty($data['bed_id'])) {
            $bedValid = Bed::query()
                ->where('id', $data['bed_id'])
                ->where('plot_id', $plot->id)
                ->exists();

            if (! $bedValid) {
                throw ValidationException::withMessages([
                    'bed_id' => ['Bedengan yang dipilih bukan bagian dari plot tersebut.'],
                ]);
            }
        }

        $variety = null;
        if (! empty($data['variety_id'])) {
            $variety = CropVariety::query()
                ->where('id', $data['variety_id'])
                ->where('crop_id', $data['crop_id'])
                ->first();

            if ($variety === null) {
                throw ValidationException::withMessages([
                    'variety_id' => ['Varietas yang dipilih bukan milik tanaman tersebut.'],
                ]);
            }
        }

        $plantingDate = Carbon::parse($data['planting_date']);
        $expectedHarvestDate = ! empty($data['expected_harvest_date'])
            ? Carbon::parse($data['expected_harvest_date'])
            : ($variety?->growing_period_days !== null
                ? $plantingDate->copy()->addDays($variety->growing_period_days)
                : null);

        $cycle = CropCycle::query()->create([
            'farm_id' => $farm->id,
            'plot_id' => $plot->id,
            'bed_id' => $data['bed_id'] ?? null,
            'crop_id' => $data['crop_id'],
            'variety_id' => $variety?->id,
            'cycle_code' => $data['cycle_code'] ?? null,
            'planting_date' => $plantingDate->toDateString(),
            'expected_harvest_date' => $expectedHarvestDate?->toDateString(),
            'initial_population' => $data['initial_population'] ?? null,
            'growth_stage' => $data['growth_stage'] ?? GrowthStage::Seedling->value,
            'status' => $data['status'] ?? CropCycleStatus::Active->value,
            'notes' => $data['notes'] ?? null,
        ]);

        $this->auditLog->record(
            action: 'crop_cycle.created',
            entityType: 'crop_cycle',
            entityId: $cycle->id,
            user: $actor,
            organizationId: $farm->organization_id,
            farmId: $farm->id,
            metadata: [
                'plot_id' => $plot->id,
                'crop_id' => $cycle->crop_id,
                'planting_date' => $cycle->planting_date->toDateString(),
            ],
            request: $request,
        );

        return $cycle->load(['crop', 'variety', 'plot', 'bed']);
    }

    /**
     * @param  array<string, mixed>  $data
     */
    public function update(CropCycle $cropCycle, User $actor, array $data, Request $request): CropCycle
    {
        $cropCycle->fill($data);
        $cropCycle->save();

        $this->auditLog->record(
            action: 'crop_cycle.updated',
            entityType: 'crop_cycle',
            entityId: $cropCycle->id,
            user: $actor,
            organizationId: $cropCycle->farm->organization_id,
            farmId: $cropCycle->farm_id,
            metadata: ['changes' => $cropCycle->getChanges()],
            request: $request,
        );

        return $cropCycle->load(['crop', 'variety', 'plot', 'bed']);
    }

    /**
     * Record a crop observation while computing authoritative plant_age_days from planting_date.
     *
     * @param  array<string, mixed>  $data
     */
    public function recordObservation(CropCycle $cropCycle, User $actor, array $data, Request $request): CropObservation
    {
        if (! empty($data['client_uuid'])) {
            $existing = CropObservation::query()->where('client_uuid', $data['client_uuid'])->first();
            if ($existing !== null) {
                return $existing;
            }
        }

        return DB::transaction(function () use ($cropCycle, $actor, $data, $request): CropObservation {
            $observationDate = Carbon::parse($data['observation_date']);
            $computedAgeDays = $cropCycle->computeAgeAtDate($observationDate);

            $observation = CropObservation::query()->create([
                'client_uuid' => $data['client_uuid'] ?? null,
                'crop_cycle_id' => $cropCycle->id,
                'observation_date' => $observationDate->toDateString(),
                'plant_age_days' => $computedAgeDays,
                'observed_stage' => $data['observed_stage'],
                'plant_condition' => $data['plant_condition'] ?? 'healthy',
                'symptoms' => $data['symptoms'] ?? [],
                'notes' => $data['notes'] ?? null,
                'created_by' => $actor->id,
                'recorded_offline' => (bool) ($data['recorded_offline'] ?? false),
                'synced_at' => now(),
            ]);

            if (! empty($data['sync_cycle_stage'])) {
                $cropCycle->update(['growth_stage' => $data['observed_stage']]);
            }

            $this->auditLog->record(
                action: 'crop_observation.created',
                entityType: 'crop_observation',
                entityId: $observation->id,
                user: $actor,
                organizationId: $cropCycle->farm->organization_id,
                farmId: $cropCycle->farm_id,
                metadata: [
                    'crop_cycle_id' => $cropCycle->id,
                    'plant_age_days' => $computedAgeDays,
                    'observed_stage' => $observation->observed_stage->value,
                    'recorded_offline' => $observation->recorded_offline,
                ],
                request: $request,
            );

            return $observation->load('creator');
        });
    }

    /**
     * Store a validated crop photograph in media_files and attach it to the crop cycle.
     *
     * @param  array<string, mixed>  $data
     *
     * @throws ValidationException
     */
    public function uploadPhoto(
        CropCycle $cropCycle,
        User $actor,
        UploadedFile $photo,
        array $data,
        Request $request,
    ): CropPhoto {
        if (! empty($data['observation_id'])) {
            $obsValid = CropObservation::query()
                ->where('id', $data['observation_id'])
                ->where('crop_cycle_id', $cropCycle->id)
                ->exists();

            if (! $obsValid) {
                throw ValidationException::withMessages([
                    'observation_id' => ['Observasi yang dipilih bukan bagian dari siklus tanam ini.'],
                ]);
            }
        }

        return DB::transaction(function () use ($cropCycle, $actor, $photo, $data, $request): CropPhoto {
            $storedPath = $photo->store("farms/{$cropCycle->farm_id}/crop-cycles/{$cropCycle->id}", 'public');

            $media = MediaFile::query()->create([
                'user_id' => $actor->id,
                'farm_id' => $cropCycle->farm_id,
                'file_name' => $photo->getClientOriginalName(),
                'storage_disk' => 'public',
                'storage_path' => $storedPath,
                'mime_type' => $photo->getMimeType() ?? 'application/octet-stream',
                'file_size' => $photo->getSize() ?: 0,
                'metadata' => [
                    'extension' => $photo->getClientOriginalExtension(),
                ],
            ]);

            $cropPhoto = CropPhoto::query()->create([
                'crop_cycle_id' => $cropCycle->id,
                'observation_id' => $data['observation_id'] ?? null,
                'media_id' => $media->id,
                'image_type' => $data['image_type'] ?? 'general',
                'captured_at' => ! empty($data['captured_at']) ? Carbon::parse($data['captured_at']) : now(),
                'metadata' => $data['metadata'] ?? null,
            ]);

            $this->auditLog->record(
                action: 'crop_photo.uploaded',
                entityType: 'crop_photo',
                entityId: $cropPhoto->id,
                user: $actor,
                organizationId: $cropCycle->farm->organization_id,
                farmId: $cropCycle->farm_id,
                metadata: [
                    'crop_cycle_id' => $cropCycle->id,
                    'image_type' => $cropPhoto->image_type->value,
                    'file_size' => $media->file_size,
                ],
                request: $request,
            );

            return $cropPhoto->load('media');
        });
    }
}
