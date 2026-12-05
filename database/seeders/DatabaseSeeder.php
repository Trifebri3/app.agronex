<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        $this->call([
            RolePermissionSeeder::class,
            CropCatalogSeeder::class,
            IoTCatalogSeeder::class,
            KnowledgeAndAiSeeder::class,
            DefaultUserSeeder::class,
            Dummy1ShowcaseSeeder::class,
            MentoringAndEducationSeeder::class,
        ]);
    }
}
