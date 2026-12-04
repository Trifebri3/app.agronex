<?php

namespace App\Http\Resources;

use App\Models\CropCycle;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin CropCycle
 */
class CropCycleResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'farm_id' => $this->farm_id,
            'plot_id' => $this->plot_id,
            'bed_id' => $this->bed_id,
            'crop_id' => $this->crop_id,
            'variety_id' => $this->variety_id,
            'cycle_code' => $this->cycle_code,
            'planting_date' => $this->planting_date?->toDateString(),
            'expected_harvest_date' => $this->expected_harvest_date?->toDateString(),
            'actual_harvest_date' => $this->actual_harvest_date?->toDateString(),
            'age_days' => $this->age_days,
            'initial_population' => $this->initial_population,
            'growth_stage' => $this->growth_stage?->value,
            'status' => $this->status?->value,
            'notes' => $this->notes,
            'farm' => new FarmResource($this->whenLoaded('farm')),
            'plot' => new PlotResource($this->whenLoaded('plot')),
            'bed' => new BedResource($this->whenLoaded('bed')),
            'crop' => new CropResource($this->whenLoaded('crop')),
            'variety' => new CropVarietyResource($this->whenLoaded('variety')),
            'observations_count' => $this->whenCounted('observations'),
            'photos_count' => $this->whenCounted('photos'),
            'observations' => CropObservationResource::collection($this->whenLoaded('observations')),
            'photos' => CropPhotoResource::collection($this->whenLoaded('photos')),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
