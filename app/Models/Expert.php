<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable([
    'name',
    'title',
    'specialty',
    'bio',
    'service_modes',
    'region',
    'available_days',
    'available_hours',
    'rating',
    'completed_sessions_count',
    'status',
])]
class Expert extends Model
{
    use HasUlids;

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'service_modes' => 'array',
            'available_days' => 'array',
            'available_hours' => 'array',
            'rating' => 'float',
            'completed_sessions_count' => 'integer',
        ];
    }

    /** @return HasMany<MentoringRequest, $this> */
    public function mentoringRequests(): HasMany
    {
        return $this->hasMany(MentoringRequest::class);
    }
}
