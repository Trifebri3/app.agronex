<?php

namespace App\Http\Resources;

use App\Models\CropPhoto;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin CropPhoto
 */
class CropPhotoResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'crop_cycle_id' => $this->crop_cycle_id,
            'observation_id' => $this->observation_id,
            'image_type' => $this->image_type?->value,
            'captured_at' => $this->captured_at?->toIso8601String(),
            'metadata' => $this->metadata,
            'media' => $this->whenLoaded('media', fn (): array => [
                'id' => $this->media->id,
                'file_name' => $this->media->file_name,
                'mime_type' => $this->media->mime_type,
                'file_size' => $this->media->file_size,
                'url' => $this->media->getUrl(),
            ]),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
