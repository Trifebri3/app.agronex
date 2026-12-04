<?php

namespace App\Http\Resources;

use App\Models\Organization;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin Organization
 */
class OrganizationResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'organization_type' => $this->organization_type?->value,
            'description' => $this->description,
            'address' => $this->address,
            'status' => $this->status,
            'farms_count' => $this->whenCounted('farms'),
            'members_count' => $this->whenCounted('members'),
            'members' => $this->whenLoaded('members', fn () => $this->members->map(fn ($member): array => [
                'id' => $member->id,
                'status' => $member->status,
                'user' => $member->user ? new UserResource($member->user) : null,
                'role' => $member->role ? [
                    'id' => $member->role->id,
                    'name' => $member->role->name,
                    'slug' => $member->role->slug,
                ] : null,
            ])),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
