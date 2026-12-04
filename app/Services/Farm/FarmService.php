<?php

namespace App\Services\Farm;

use App\Models\Bed;
use App\Models\CropCycle;
use App\Models\Farm;
use App\Models\FarmActivity;
use App\Models\FarmMember;
use App\Models\Plot;
use App\Models\Role;
use App\Models\User;
use App\Services\IAM\AuditLogService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class FarmService
{
    public function __construct(public AuditLogService $auditLog) {}

    /**
     * @param  array<string, mixed>  $data
     */
    public function create(User $owner, array $data, Request $request): Farm
    {
        return DB::transaction(function () use ($owner, $data, $request): Farm {
            $farm = Farm::query()->create([
                'organization_id' => $data['organization_id'],
                'owner_id' => $owner->id,
                'name' => $data['name'],
                'location' => $data['location'] ?? null,
                'latitude' => $data['latitude'] ?? null,
                'longitude' => $data['longitude'] ?? null,
                'area' => $data['area'] ?? null,
                'area_unit' => $data['area_unit'] ?? 'ha',
                'elevation' => $data['elevation'] ?? null,
                'description' => $data['description'] ?? null,
                'farming_mode' => $data['farming_mode'] ?? 'precision',
                'timezone' => $data['timezone'] ?? 'Asia/Jakarta',
            ]);

            $managerRole = Role::query()->where('slug', 'farm_manager')->firstOrFail();

            FarmMember::query()->create([
                'farm_id' => $farm->id,
                'user_id' => $owner->id,
                'role_id' => $managerRole->id,
                'joined_at' => now(),
                'status' => 'active',
            ]);

            $this->auditLog->record(
                action: 'farm.created',
                entityType: 'farm',
                entityId: $farm->id,
                user: $owner,
                organizationId: $farm->organization_id,
                farmId: $farm->id,
                metadata: ['name' => $farm->name, 'farming_mode' => $farm->farming_mode->value],
                request: $request,
            );

            return $farm;
        });
    }

    /**
     * @param  array<string, mixed>  $data
     */
    public function update(Farm $farm, User $actor, array $data, Request $request): Farm
    {
        $farm->fill($data);
        $farm->save();

        $this->auditLog->record(
            action: 'farm.updated',
            entityType: 'farm',
            entityId: $farm->id,
            user: $actor,
            organizationId: $farm->organization_id,
            farmId: $farm->id,
            metadata: ['changes' => $farm->getChanges()],
            request: $request,
        );

        return $farm;
    }

    public function delete(Farm $farm, User $actor, Request $request): void
    {
        $farm->delete();

        $this->auditLog->record(
            action: 'farm.deleted',
            entityType: 'farm',
            entityId: $farm->id,
            user: $actor,
            organizationId: $farm->organization_id,
            farmId: $farm->id,
            metadata: ['name' => $farm->name],
            request: $request,
        );
    }

    /**
     * @throws ValidationException
     */
    public function assignMember(Farm $farm, User $actor, string $email, string $roleSlug, Request $request): FarmMember
    {
        $targetUser = User::query()->where('email', $email)->first();

        if ($targetUser === null) {
            throw ValidationException::withMessages([
                'email' => ['Pengguna AGRONEX dengan alamat email tersebut tidak ditemukan.'],
            ]);
        }

        $role = Role::query()->where('slug', $roleSlug)->first();
        if ($role === null) {
            throw ValidationException::withMessages([
                'role_slug' => ['Peran yang dipilih tidak valid.'],
            ]);
        }

        $member = FarmMember::query()->updateOrCreate(
            [
                'farm_id' => $farm->id,
                'user_id' => $targetUser->id,
            ],
            [
                'role_id' => $role->id,
                'joined_at' => now(),
                'status' => 'active',
            ],
        );

        $this->auditLog->record(
            action: 'farm.member_assigned',
            entityType: 'farm_member',
            entityId: $member->id,
            user: $actor,
            organizationId: $farm->organization_id,
            farmId: $farm->id,
            metadata: ['member_user_id' => $targetUser->id, 'role_slug' => $role->slug],
            request: $request,
        );

        return $member->load(['user', 'role']);
    }

    /**
     * Record a farm activity with optional idempotent client_uuid for offline PWA sync.
     *
     * @param  array<string, mixed>  $data
     *
     * @throws ValidationException
     */
    public function logActivity(Farm $farm, User $actor, array $data, Request $request): FarmActivity
    {
        if (! empty($data['client_uuid'])) {
            $existing = FarmActivity::query()->where('client_uuid', $data['client_uuid'])->first();
            if ($existing !== null) {
                return $existing;
            }
        }

        if (! empty($data['plot_id'])) {
            $plotBelongs = Plot::query()
                ->where('id', $data['plot_id'])
                ->where('farm_id', $farm->id)
                ->exists();

            if (! $plotBelongs) {
                throw ValidationException::withMessages([
                    'plot_id' => ['Plot yang dipilih bukan bagian dari lahan ini.'],
                ]);
            }
        }

        if (! empty($data['bed_id'])) {
            $bedQuery = Bed::query()->where('id', $data['bed_id']);
            if (! empty($data['plot_id'])) {
                $bedQuery->where('plot_id', $data['plot_id']);
            } else {
                $bedQuery->whereHas('plot', fn ($q) => $q->where('farm_id', $farm->id));
            }

            if (! $bedQuery->exists()) {
                throw ValidationException::withMessages([
                    'bed_id' => ['Bedengan yang dipilih tidak sesuai dengan plot atau lahan ini.'],
                ]);
            }
        }

        if (! empty($data['crop_cycle_id'])) {
            $cycleBelongs = CropCycle::query()
                ->where('id', $data['crop_cycle_id'])
                ->where('farm_id', $farm->id)
                ->exists();

            if (! $cycleBelongs) {
                throw ValidationException::withMessages([
                    'crop_cycle_id' => ['Siklus tanam yang dipilih bukan bagian dari lahan ini.'],
                ]);
            }
        }

        $activity = FarmActivity::query()->create([
            'client_uuid' => $data['client_uuid'] ?? null,
            'farm_id' => $farm->id,
            'plot_id' => $data['plot_id'] ?? null,
            'bed_id' => $data['bed_id'] ?? null,
            'crop_cycle_id' => $data['crop_cycle_id'] ?? null,
            'user_id' => $actor->id,
            'activity_type' => $data['activity_type'],
            'activity_date' => $data['activity_date'],
            'description' => $data['description'],
            'input_details' => $data['input_details'] ?? null,
            'quantity' => $data['quantity'] ?? null,
            'unit' => $data['unit'] ?? null,
            'evidence_media_id' => $data['evidence_media_id'] ?? null,
            'recorded_offline' => (bool) ($data['recorded_offline'] ?? false),
            'synced_at' => now(),
        ]);

        $this->auditLog->record(
            action: 'farm_activity.created',
            entityType: 'farm_activity',
            entityId: $activity->id,
            user: $actor,
            organizationId: $farm->organization_id,
            farmId: $farm->id,
            metadata: [
                'activity_type' => $activity->activity_type->value,
                'recorded_offline' => $activity->recorded_offline,
            ],
            request: $request,
        );

        return $activity;
    }
}
