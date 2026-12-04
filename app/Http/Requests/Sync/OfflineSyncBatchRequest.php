<?php

namespace App\Http\Requests\Sync;

use Illuminate\Foundation\Http\FormRequest;

class OfflineSyncBatchRequest extends FormRequest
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
            'items' => ['required', 'array', 'min:1', 'max:100'],
            'items.*.client_uuid' => ['required', 'string', 'max:64'],
            'items.*.entity_type' => ['required', 'string', 'max:60'],
            'items.*.farm_id' => ['required', 'string', 'max:64'],
            'items.*.created_at' => ['required', 'date'],
            'items.*.payload' => ['required', 'array'],
        ];
    }
}
