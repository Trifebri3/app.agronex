<?php

namespace Database\Seeders;

use App\Enums\OrganizationType;
use App\Models\Organization;
use App\Models\OrganizationUser;
use App\Models\Role;
use App\Models\User;
use Illuminate\Database\Seeder;

class DefaultUserSeeder extends Seeder
{
    /**
     * Seed akun pengguna dummy untuk pengembangan lokal AGRONEX.
     */
    public function run(): void
    {
        $ownerRole = Role::query()->where('slug', 'org_owner')->first();
        if ($ownerRole === null) {
            $this->call(RolePermissionSeeder::class);
            $ownerRole = Role::query()->where('slug', 'org_owner')->firstOrFail();
        }

        $organization = Organization::query()->firstOrCreate(
            ['name' => 'AGRONEX Nusantara'],
            [
                'organization_type' => OrganizationType::Agribusiness,
                'description' => 'Organisasi default untuk pengelolaan lahan, plot, dan siklus tanam AGRONEX.',
                'address' => 'Bandung, Jawa Barat',
                'status' => 'active',
            ],
        );

        $accounts = [
            [
                'email' => 'demo@agronex.id',
                'name' => 'Akun Demo AGRONEX',
                'password' => '1',
                'phone' => '+6281200000000',
            ],
            [
                'email' => 'admin@agronex.id',
                'name' => 'Admin AGRONEX',
                'password' => '1',
                'phone' => '+6281200000001',
            ],
        ];

        foreach ($accounts as $account) {
            $user = User::query()->updateOrCreate(
                ['email' => $account['email']],
                [
                    'name' => $account['name'],
                    'password' => $account['password'],
                    'phone' => $account['phone'],
                    'preferred_language' => 'id',
                    'email_verified_at' => now(),
                ],
            );

            OrganizationUser::query()->firstOrCreate(
                [
                    'organization_id' => $organization->id,
                    'user_id' => $user->id,
                ],
                [
                    'role_id' => $ownerRole->id,
                    'status' => 'active',
                ],
            );
        }
    }
}
