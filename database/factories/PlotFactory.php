<?php

namespace Database\Factories;

use App\Enums\PlotStatus;
use App\Models\Farm;
use App\Models\Plot;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Plot>
 */
class PlotFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'farm_id' => Farm::factory(),
            'name' => 'Blok '.fake()->bothify('?-##'),
            'area' => fake()->randomFloat(2, 100, 2500),
            'area_unit' => 'm2',
            'soil_type' => fake()->randomElement(['Andosol', 'Latosol', 'Aluvial', 'Regosol']),
            'soil_description' => fake()->sentence(),
            'status' => PlotStatus::Active,
        ];
    }
}
