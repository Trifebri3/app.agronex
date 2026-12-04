<?php

namespace App\Http\Resources;

use App\Models\CropObservation;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin CropObservation
 */
class CropObservationResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'client_uuid' => $this->client_uuid,
            'crop_cycle_id' => $this->crop_cycle_id,
            'observation_date' => $this->observation_date?->toDateString(),
            'plant_age_days' => $this->plant_age_days,
            'observed_stage' => $this->observed_stage?->value,
            'plant_condition' => $this->plant_condition?->value,
            'symptoms' => $this->symptoms ?? [],
            'notes' => $this->notes,
            'recorded_offline' => $this->recorded_offline,
            'synced_at' => $this->synced_at?->toIso8601String(),
            'creator' => new UserResource($this->whenLoaded('creator')),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
