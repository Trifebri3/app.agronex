<?php

namespace App\Policies;

use App\Models\Organization;
use App\Models\User;
use App\Services\IAM\RbacService;

class OrganizationPolicy
{
    public function __construct(public RbacService $rbac) {}

    public function view(User $user, Organization $organization): bool
    {
        return $this->rbac->userHasOrganizationPermission($user, $organization, 'organizations.view');
    }

    public function update(User $user, Organization $organization): bool
    {
        return $this->rbac->userHasOrganizationPermission($user, $organization, 'organizations.manage');
    }

    public function manageMembers(User $user, Organization $organization): bool
    {
        return $this->rbac->userHasOrganizationPermission($user, $organization, 'organizations.members.manage');
    }

    public function createFarm(User $user, Organization $organization): bool
    {
        return $this->rbac->userHasOrganizationPermission($user, $organization, 'farms.create');
    }
}
