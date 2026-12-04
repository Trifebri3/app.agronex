<?php

namespace App\Policies;

use App\Models\Farm;
use App\Models\User;
use App\Services\IAM\RbacService;

class FarmPolicy
{
    public function __construct(public RbacService $rbac) {}

    public function view(User $user, Farm $farm): bool
    {
        return $this->rbac->userHasFarmPermission($user, $farm, 'farms.view');
    }

    public function update(User $user, Farm $farm): bool
    {
        return $this->rbac->userHasFarmPermission($user, $farm, 'farms.update');
    }

    public function delete(User $user, Farm $farm): bool
    {
        return $this->rbac->userHasFarmPermission($user, $farm, 'farms.delete');
    }

    public function manageMembers(User $user, Farm $farm): bool
    {
        return $this->rbac->userHasFarmPermission($user, $farm, 'farms.members.manage');
    }

    public function managePlots(User $user, Farm $farm): bool
    {
        return $this->rbac->userHasFarmPermission($user, $farm, 'plots.manage');
    }

    public function logActivity(User $user, Farm $farm): bool
    {
        return $this->rbac->userHasFarmPermission($user, $farm, 'activities.create');
    }

    public function manageCrops(User $user, Farm $farm): bool
    {
        return $this->rbac->userHasFarmPermission($user, $farm, 'crops.manage');
    }

    public function viewAuditLogs(User $user, Farm $farm): bool
    {
        return $this->rbac->userHasFarmPermission($user, $farm, 'audit.view');
    }
}
