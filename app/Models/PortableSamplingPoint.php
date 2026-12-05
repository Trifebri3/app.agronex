<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'session_id',
    'point_number',
    'point_label',
    'latitude',
    'longitude',
    'rel_x',
    'rel_y',
    'readings',
    'condition_flag',
    'notes',
    'measured_at',
])]
class PortableSamplingPoint extends Model
{
    use HasUlids;

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'point_number' => 'integer',
            'latitude' => 'float',
            'longitude' => 'float',
            'rel_x' => 'float',
            'rel_y' => 'float',
            'readings' => 'array',
            'measured_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<PortableSamplingSession, $this> */
    public function session(): BelongsTo
    {
        return $this->belongsTo(PortableSamplingSession::class, 'session_id');
    }
}
