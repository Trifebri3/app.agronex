<?php

namespace Database\Factories;

use App\Enums\FarmingMode;
use App\Models\Farm;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Farm>
 */
class FarmFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'organization_id' => Organization::factory(),
            'owner_id' => User::factory(),
            'name' => 'Kebun '.fake()->city(),
            'location' => fake()->city().', Indonesia',
            'latitude' => fake()->latitude(-8.5, -6.0),
            'longitude' => fake()->longitude(106.5, 114.0),
            'area' => fake()->randomFloat(2, 0.25, 15.0),
            'area_unit' => 'ha',
            'elevation' => fake()->randomFloat(1, 50, 1200),
            'description' => fake()->sentence(),
            'farming_mode' => FarmingMode::Precision,
            'timezone' => 'Asia/Jakarta',
        ];
    }
}
