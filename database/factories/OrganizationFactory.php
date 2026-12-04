<?php

namespace Database\Factories;

use App\Enums\OrganizationType;
use App\Models\Organization;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Organization>
 */
class OrganizationFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'name' => fake()->company().' Agro',
            'organization_type' => fake()->randomElement(OrganizationType::cases()),
            'description' => fake()->sentence(),
            'address' => fake()->address(),
            'status' => 'active',
        ];
    }
}
