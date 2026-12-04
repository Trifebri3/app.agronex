<?php

namespace App\Policies;

use App\Models\Bed;
use App\Models\User;
use App\Services\IAM\RbacService;

class BedPolicy
{
    public function __construct(public RbacService $rbac) {}

    public function view(User $user, Bed $bed): bool
    {
        return $this->rbac->userHasFarmPermission($user, $bed->plot->farm, 'plots.view');
    }

    public function update(User $user, Bed $bed): bool
    {
        return $this->rbac->userHasFarmPermission($user, $bed->plot->farm, 'plots.manage');
    }

    public function delete(User $user, Bed $bed): bool
    {
        return $this->rbac->userHasFarmPermission($user, $bed->plot->farm, 'plots.manage');
    }
}
