<?php

namespace App\Http\Requests\Crop;

use App\Enums\CropCycleStatus;
use App\Enums\GrowthStage;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateCropCycleRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user() !== null;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'cycle_code' => ['nullable', 'string', 'max:50'],
            'planting_date' => ['sometimes', 'date'],
            'expected_harvest_date' => ['nullable', 'date'],
            'actual_harvest_date' => ['nullable', 'date'],
            'initial_population' => ['nullable', 'integer', 'min:1'],
            'growth_stage' => ['sometimes', Rule::enum(GrowthStage::class)],
            'status' => ['sometimes', Rule::enum(CropCycleStatus::class)],
            'notes' => ['nullable', 'string', 'max:2000'],
        ];
    }
}
