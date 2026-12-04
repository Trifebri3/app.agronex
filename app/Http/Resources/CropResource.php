<?php

namespace App\Http\Resources;

use App\Models\Crop;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin Crop
 */
class CropResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'scientific_name' => $this->scientific_name,
            'crop_category' => $this->crop_category?->value,
            'description' => $this->description,
            'varieties' => CropVarietyResource::collection($this->whenLoaded('varieties')),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
