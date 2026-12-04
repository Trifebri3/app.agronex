<?php

namespace App\Services\IAM;

use App\Models\Farm;
use App\Models\FarmMember;
use App\Models\Organization;
use App\Models\OrganizationUser;
use App\Models\Role;
use App\Models\User;
use Illuminate\Support\Collection;

class RbacService
{
    public function userHasOrganizationPermission(User $user, Organization $organization, string $permissionSlug): bool
    {
        $membership = OrganizationUser::query()
            ->with('role.permissions')
            ->where('organization_id', $organization->id)
            ->where('user_id', $user->id)
            ->where('status', 'active')
            ->first();

        if ($membership === null || $membership->role === null) {
            return false;
        }

        return $membership->role->hasPermission($permissionSlug);
    }

    public function userHasFarmPermission(User $user, Farm $farm, string $permissionSlug): bool
    {
        if ($farm->owner_id === $user->id) {
            return true;
        }

        $farmMembership = FarmMember::query()
            ->with('role.permissions')
            ->where('farm_id', $farm->id)
            ->where('user_id', $user->id)
            ->where('status', 'active')
            ->first();

        if ($farmMembership !== null && $farmMembership->role !== null && $farmMembership->role->hasPermission($permissionSlug)) {
            return true;
        }

        $orgMembership = OrganizationUser::query()
            ->with('role.permissions')
            ->where('organization_id', $farm->organization_id)
            ->where('user_id', $user->id)
            ->where('status', 'active')
            ->first();

        if ($orgMembership !== null && $orgMembership->role !== null && $orgMembership->role->hasPermission($permissionSlug)) {
            return true;
        }

        return false;
    }

    /**
     * @return Collection<int, string>
     */
    public function accessibleOrganizationIds(User $user): Collection
    {
        return OrganizationUser::query()
            ->where('user_id', $user->id)
            ->where('status', 'active')
            ->pluck('organization_id');
    }

    /**
     * @return Collection<int, string>
     */
    public function accessibleFarmIds(User $user): Collection
    {
        $ownedFarmIds = Farm::query()
            ->where('owner_id', $user->id)
            ->pluck('id');

        $memberFarmIds = FarmMember::query()
            ->where('user_id', $user->id)
            ->where('status', 'active')
            ->pluck('farm_id');

        $orgIds = $this->accessibleOrganizationIds($user);

        $orgFarmIds = $orgIds->isEmpty()
            ? collect()
            : Farm::query()->whereIn('organization_id', $orgIds)->pluck('id');

        return $ownedFarmIds
            ->merge($memberFarmIds)
            ->merge($orgFarmIds)
            ->unique()
            ->values();
    }

    public function resolveRoleBySlug(string $slug): Role
    {
        return Role::query()->where('slug', $slug)->firstOrFail();
    }
}
