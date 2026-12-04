<?php

namespace App\Http\Requests\Crop;

use App\Enums\CropCategory;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreCropRequest extends FormRequest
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
            'scientific_name' => ['nullable', 'string', 'max:160'],
            'crop_category' => ['required', Rule::enum(CropCategory::class)],
            'description' => ['nullable', 'string', 'max:1500'],
        ];
    }
}
