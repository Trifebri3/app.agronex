<?php

namespace App\Http\Resources;

use App\Models\Plot;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin Plot
 */
class PlotResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'farm_id' => $this->farm_id,
            'name' => $this->name,
            'area' => $this->area,
            'area_unit' => $this->area_unit,
            'soil_type' => $this->soil_type,
            'soil_description' => $this->soil_description,
            'geometry' => $this->geometry,
            'status' => $this->status?->value,
            'beds_count' => $this->whenCounted('beds'),
            'crop_cycles_count' => $this->whenCounted('cropCycles'),
            'beds' => BedResource::collection($this->whenLoaded('beds')),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
