<?php

namespace App\Http\Resources;

use App\Models\CropVariety;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin CropVariety
 */
class CropVarietyResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'crop_id' => $this->crop_id,
            'variety_name' => $this->variety_name,
            'characteristics' => $this->characteristics,
            'growing_period_days' => $this->growing_period_days,
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
