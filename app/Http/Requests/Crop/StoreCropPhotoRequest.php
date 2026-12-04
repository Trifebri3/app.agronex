<?php

namespace App\Http\Requests\Crop;

use App\Enums\ImageType;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreCropPhotoRequest extends FormRequest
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
            'photo' => ['required', 'file', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
            'observation_id' => ['nullable', 'string', 'exists:crop_observations,id'],
            'image_type' => ['nullable', Rule::enum(ImageType::class)],
            'captured_at' => ['nullable', 'date'],
            'metadata' => ['nullable', 'array'],
        ];
    }
}
