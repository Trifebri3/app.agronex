<?php

namespace App\Http\Requests\Crop;

use App\Enums\GrowthStage;
use App\Enums\PlantCondition;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreCropObservationRequest extends FormRequest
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
            'client_uuid' => ['nullable', 'string', 'max:64'],
            'observation_date' => ['required', 'date'],
            'observed_stage' => ['required', Rule::enum(GrowthStage::class)],
            'plant_condition' => ['nullable', Rule::enum(PlantCondition::class)],
            'symptoms' => ['nullable', 'array'],
            'symptoms.*' => ['string', 'max:120'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'sync_cycle_stage' => ['nullable', 'boolean'],
            'recorded_offline' => ['nullable', 'boolean'],
        ];
    }
}
