<?php

namespace App\Http\Requests\Farm;

use App\Enums\FarmingMode;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreFarmRequest extends FormRequest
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
            'organization_id' => ['required', 'string', 'exists:organizations,id'],
            'name' => ['required', 'string', 'max:150'],
            'location' => ['nullable', 'string', 'max:255'],
            'latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180'],
            'area' => ['nullable', 'numeric', 'min:0'],
            'area_unit' => ['nullable', 'string', Rule::in(['m2', 'ha', 'are'])],
            'elevation' => ['nullable', 'numeric', 'between:-500,6000'],
            'description' => ['nullable', 'string', 'max:1500'],
            'farming_mode' => ['nullable', Rule::enum(FarmingMode::class)],
            'timezone' => ['nullable', 'timezone:all'],
        ];
    }
}
