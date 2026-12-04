<?php

namespace App\Policies;

use App\Models\CropCycle;
use App\Models\User;
use App\Services\IAM\RbacService;

class CropCyclePolicy
{
    public function __construct(public RbacService $rbac) {}

    public function view(User $user, CropCycle $cropCycle): bool
    {
        return $this->rbac->userHasFarmPermission($user, $cropCycle->farm, 'crops.view');
    }

    public function update(User $user, CropCycle $cropCycle): bool
    {
        return $this->rbac->userHasFarmPermission($user, $cropCycle->farm, 'crops.manage');
    }

    public function delete(User $user, CropCycle $cropCycle): bool
    {
        return $this->rbac->userHasFarmPermission($user, $cropCycle->farm, 'crops.manage');
    }

    public function recordObservation(User $user, CropCycle $cropCycle): bool
    {
        return $this->rbac->userHasFarmPermission($user, $cropCycle->farm, 'observations.create');
    }

    public function uploadPhoto(User $user, CropCycle $cropCycle): bool
    {
        return $this->rbac->userHasFarmPermission($user, $cropCycle->farm, 'photos.create');
    }
}
