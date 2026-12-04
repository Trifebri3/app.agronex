<?php

namespace Database\Factories;

use App\Enums\CropCategory;
use App\Models\Crop;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Crop>
 */
class CropFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'name' => fake()->unique()->word(),
            'scientific_name' => fake()->words(2, true),
            'crop_category' => fake()->randomElement(CropCategory::cases()),
            'description' => fake()->sentence(),
        ];
    }
}
