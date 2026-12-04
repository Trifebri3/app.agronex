<?php

namespace Database\Seeders;

use App\Models\Permission;
use App\Models\Role;
use Illuminate\Database\Seeder;

class RolePermissionSeeder extends Seeder
{
    /**
     * Seed default AGRONEX roles and granular module permissions.
     */
    public function run(): void
    {
        $permissions = [
            ['name' => 'View Organizations', 'slug' => 'organizations.view', 'module' => 'iam'],
            ['name' => 'Manage Organizations', 'slug' => 'organizations.manage', 'module' => 'iam'],
            ['name' => 'Manage Organization Members', 'slug' => 'organizations.members.manage', 'module' => 'iam'],

            ['name' => 'View Farms', 'slug' => 'farms.view', 'module' => 'farm'],
            ['name' => 'Create Farms', 'slug' => 'farms.create', 'module' => 'farm'],
            ['name' => 'Update Farms', 'slug' => 'farms.update', 'module' => 'farm'],
            ['name' => 'Delete Farms', 'slug' => 'farms.delete', 'module' => 'farm'],
            ['name' => 'Manage Farm Members', 'slug' => 'farms.members.manage', 'module' => 'farm'],

            ['name' => 'View Plots & Beds', 'slug' => 'plots.view', 'module' => 'farm'],
            ['name' => 'Manage Plots & Beds', 'slug' => 'plots.manage', 'module' => 'farm'],
            ['name' => 'Log Farm Activities', 'slug' => 'activities.create', 'module' => 'farm'],

            ['name' => 'View Crops & Cycles', 'slug' => 'crops.view', 'module' => 'crop'],
            ['name' => 'Manage Crop Cycles', 'slug' => 'crops.manage', 'module' => 'crop'],
            ['name' => 'Record Crop Observations', 'slug' => 'observations.create', 'module' => 'crop'],
            ['name' => 'Upload Crop Photos', 'slug' => 'photos.create', 'module' => 'crop'],

            ['name' => 'View Audit Logs', 'slug' => 'audit.view', 'module' => 'infrastructure'],
        ];

        $permissionMap = [];
        foreach ($permissions as $item) {
            $permission = Permission::query()->firstOrCreate(
                ['slug' => $item['slug']],
                ['name' => $item['name'], 'module' => $item['module']],
            );
            $permissionMap[$item['slug']] = $permission->id;
        }

        $roles = [
            [
                'name' => 'Organization Owner',
                'slug' => 'org_owner',
                'scope' => 'organization',
                'description' => 'Full ownership and administrative authority over the organization and its farms.',
                'permissions' => array_keys($permissionMap),
            ],
            [
                'name' => 'Organization Admin',
                'slug' => 'org_admin',
                'scope' => 'organization',
                'description' => 'Manages organization farms, members, plots, and crops.',
                'permissions' => [
                    'organizations.view',
                    'organizations.members.manage',
                    'farms.view',
                    'farms.create',
                    'farms.update',
                    'farms.members.manage',
                    'plots.view',
                    'plots.manage',
                    'activities.create',
                    'crops.view',
                    'crops.manage',
                    'observations.create',
                    'photos.create',
                    'audit.view',
                ],
            ],
            [
                'name' => 'Farm Manager',
                'slug' => 'farm_manager',
                'scope' => 'farm',
                'description' => 'Manages daily operations, plots, beds, crop cycles, and field team on assigned farms.',
                'permissions' => [
                    'farms.view',
                    'farms.update',
                    'farms.members.manage',
                    'plots.view',
                    'plots.manage',
                    'activities.create',
                    'crops.view',
                    'crops.manage',
                    'observations.create',
                    'photos.create',
                    'audit.view',
                ],
            ],
            [
                'name' => 'Agronomist',
                'slug' => 'agronomist',
                'scope' => 'farm',
                'description' => 'Monitors crop development, updates growth stages, and logs field observations.',
                'permissions' => [
                    'farms.view',
                    'plots.view',
                    'activities.create',
                    'crops.view',
                    'crops.manage',
                    'observations.create',
                    'photos.create',
                ],
            ],
            [
                'name' => 'Field Operator',
                'slug' => 'field_operator',
                'scope' => 'farm',
                'description' => 'Records field activities, crop observations, and crop photographs.',
                'permissions' => [
                    'farms.view',
                    'plots.view',
                    'activities.create',
                    'crops.view',
                    'observations.create',
                    'photos.create',
                ],
            ],
            [
                'name' => 'Viewer',
                'slug' => 'viewer',
                'scope' => 'farm',
                'description' => 'Read-only access to assigned farms, plots, and crop cycles.',
                'permissions' => [
                    'organizations.view',
                    'farms.view',
                    'plots.view',
                    'crops.view',
                ],
            ],
        ];

        foreach ($roles as $roleData) {
            $role = Role::query()->firstOrCreate(
                ['slug' => $roleData['slug']],
                [
                    'name' => $roleData['name'],
                    'scope' => $roleData['scope'],
                    'description' => $roleData['description'],
                ],
            );

            $permissionIds = array_map(
                static fn (string $slug): string => $permissionMap[$slug],
                $roleData['permissions'],
            );

            $role->permissions()->sync($permissionIds);
        }
    }
}
