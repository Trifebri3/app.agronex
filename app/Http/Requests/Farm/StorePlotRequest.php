<?php

namespace App\Http\Requests\Farm;

use App\Enums\PlotStatus;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StorePlotRequest extends FormRequest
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
            'name' => ['required', 'string', 'max:120'],
            'area' => ['nullable', 'numeric', 'min:0'],
            'area_unit' => ['nullable', 'string', Rule::in(['m2', 'ha', 'are'])],
            'soil_type' => ['nullable', 'string', 'max:80'],
            'soil_description' => ['nullable', 'string', 'max:1000'],
            'geometry' => ['nullable', 'array'],
            'status' => ['nullable', Rule::enum(PlotStatus::class)],
        ];
    }
}
