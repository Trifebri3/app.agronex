<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable([
    'title',
    'event_type',
    'delivery_mode',
    'speaker_name',
    'speaker_title',
    'summary',
    'syllabus',
    'starts_at',
    'ends_at',
    'location_or_link',
    'capacity',
    'enrolled_count',
    'is_free',
    'price_idr',
    'status',
])]
class EducationEvent extends Model
{
    use HasUlids;

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'starts_at' => 'datetime',
            'ends_at' => 'datetime',
            'capacity' => 'integer',
            'enrolled_count' => 'integer',
            'is_free' => 'boolean',
            'price_idr' => 'float',
        ];
    }

    /** @return HasMany<EducationEnrollment, $this> */
    public function enrollments(): HasMany
    {
        return $this->hasMany(EducationEnrollment::class, 'event_id');
    }
}
