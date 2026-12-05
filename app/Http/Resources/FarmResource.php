<?php

namespace App\Http\Resources;

use App\Models\Farm;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin Farm
 */
class FarmResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'organization_id' => $this->organization_id,
            'owner_id' => $this->owner_id,
            'name' => $this->name,
            'location' => $this->location,
            'latitude' => $this->latitude,
            'longitude' => $this->longitude,
            'geometry' => $this->geometry,
            'area' => $this->area,
            'area_unit' => $this->area_unit,
            'elevation' => $this->elevation,
            'description' => $this->description,
            'farming_mode' => $this->farming_mode?->value,
            'timezone' => $this->timezone,
            'plots_count' => $this->whenCounted('plots'),
            'crop_cycles_count' => $this->whenCounted('cropCycles'),
            'active_crop_cycles_count' => $this->when(isset($this->active_crop_cycles_count), fn () => (int) $this->active_crop_cycles_count),
            'organization' => new OrganizationResource($this->whenLoaded('organization')),
            'owner' => new UserResource($this->whenLoaded('owner')),
            'plots' => PlotResource::collection($this->whenLoaded('plots')),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
