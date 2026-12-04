<?php

namespace App\Services\IAM;

use App\Models\Organization;
use App\Models\OrganizationUser;
use App\Models\Role;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class OrganizationService
{
    public function __construct(public AuditLogService $auditLog) {}

    /**
     * @param  array<string, mixed>  $data
     */
    public function create(User $creator, array $data, Request $request): Organization
    {
        return DB::transaction(function () use ($creator, $data, $request): Organization {
            $organization = Organization::query()->create([
                'name' => $data['name'],
                'organization_type' => $data['organization_type'] ?? 'individual',
                'description' => $data['description'] ?? null,
                'address' => $data['address'] ?? null,
                'status' => 'active',
            ]);

            $ownerRole = Role::query()->where('slug', 'org_owner')->firstOrFail();

            OrganizationUser::query()->create([
                'organization_id' => $organization->id,
                'user_id' => $creator->id,
                'role_id' => $ownerRole->id,
                'status' => 'active',
            ]);

            $this->auditLog->record(
                action: 'organization.created',
                entityType: 'organization',
                entityId: $organization->id,
                user: $creator,
                organizationId: $organization->id,
                metadata: ['name' => $organization->name],
                request: $request,
            );

            return $organization;
        });
    }

    /**
     * @throws ValidationException
     */
    public function assignMember(
        Organization $organization,
        User $actor,
        string $email,
        string $roleSlug,
        Request $request,
    ): OrganizationUser {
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

        $membership = OrganizationUser::query()->updateOrCreate(
            [
                'organization_id' => $organization->id,
                'user_id' => $targetUser->id,
            ],
            [
                'role_id' => $role->id,
                'status' => 'active',
            ],
        );

        $this->auditLog->record(
            action: 'organization.member_assigned',
            entityType: 'organization_user',
            entityId: $membership->id,
            user: $actor,
            organizationId: $organization->id,
            metadata: [
                'member_user_id' => $targetUser->id,
                'role_slug' => $role->slug,
            ],
            request: $request,
        );

        return $membership->load(['user', 'role']);
    }
}
