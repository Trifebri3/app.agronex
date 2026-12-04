<?php

namespace App\Http\Requests\Crop;

use App\Enums\CropCycleStatus;
use App\Enums\GrowthStage;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreCropCycleRequest extends FormRequest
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
            'farm_id' => ['required', 'string', 'exists:farms,id'],
            'plot_id' => ['required', 'string', 'exists:plots,id'],
            'bed_id' => ['nullable', 'string', 'exists:beds,id'],
            'crop_id' => ['required', 'string', 'exists:crops,id'],
            'variety_id' => ['nullable', 'string', 'exists:crop_varieties,id'],
            'cycle_code' => ['nullable', 'string', 'max:50'],
            'planting_date' => ['required', 'date'],
            'expected_harvest_date' => ['nullable', 'date', 'after_or_equal:planting_date'],
            'initial_population' => ['nullable', 'integer', 'min:1'],
            'growth_stage' => ['nullable', Rule::enum(GrowthStage::class)],
            'status' => ['nullable', Rule::enum(CropCycleStatus::class)],
            'notes' => ['nullable', 'string', 'max:2000'],
        ];
    }
}
