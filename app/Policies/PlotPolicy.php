<?php

namespace App\Policies;

use App\Models\Plot;
use App\Models\User;
use App\Services\IAM\RbacService;

class PlotPolicy
{
    public function __construct(public RbacService $rbac) {}

    public function view(User $user, Plot $plot): bool
    {
        return $this->rbac->userHasFarmPermission($user, $plot->farm, 'plots.view');
    }

    public function update(User $user, Plot $plot): bool
    {
        return $this->rbac->userHasFarmPermission($user, $plot->farm, 'plots.manage');
    }

    public function delete(User $user, Plot $plot): bool
    {
        return $this->rbac->userHasFarmPermission($user, $plot->farm, 'plots.manage');
    }
}
