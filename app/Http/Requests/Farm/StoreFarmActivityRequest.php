<?php

namespace App\Http\Requests\Farm;

use App\Enums\ActivityType;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreFarmActivityRequest extends FormRequest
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
            'plot_id' => ['nullable', 'string', 'exists:plots,id'],
            'bed_id' => ['nullable', 'string', 'exists:beds,id'],
            'crop_cycle_id' => ['nullable', 'string', 'exists:crop_cycles,id'],
            'activity_type' => ['required', Rule::enum(ActivityType::class)],
            'activity_date' => ['required', 'date'],
            'description' => ['required', 'string', 'max:2000'],
            'input_details' => ['nullable', 'array'],
            'quantity' => ['nullable', 'numeric', 'min:0'],
            'unit' => ['nullable', 'string', 'max:32'],
            'recorded_offline' => ['nullable', 'boolean'],
        ];
    }
}
