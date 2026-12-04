<?php

namespace App\Http\Resources;

use App\Models\FarmActivity;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin FarmActivity
 */
class FarmActivityResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'client_uuid' => $this->client_uuid,
            'farm_id' => $this->farm_id,
            'plot_id' => $this->plot_id,
            'bed_id' => $this->bed_id,
            'crop_cycle_id' => $this->crop_cycle_id,
            'activity_type' => $this->activity_type?->value,
            'activity_date' => $this->activity_date?->toDateString(),
            'description' => $this->description,
            'input_details' => $this->input_details,
            'quantity' => $this->quantity,
            'unit' => $this->unit,
            'recorded_offline' => $this->recorded_offline,
            'synced_at' => $this->synced_at?->toIso8601String(),
            'user' => new UserResource($this->whenLoaded('user')),
            'plot' => new PlotResource($this->whenLoaded('plot')),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
