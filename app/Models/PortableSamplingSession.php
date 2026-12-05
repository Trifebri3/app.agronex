<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

#[Fillable([
    'farm_id',
    'plot_id',
    'created_by',
    'sensor_domain',
    'title',
    'sampling_pattern',
    'target_points',
    'recorded_points',
    'crop_name',
    'plant_age_days',
    'status',
    'summary_stats',
    'action_plan',
    'completed_at',
])]
class PortableSamplingSession extends Model
{
    use HasUlids, SoftDeletes;

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'target_points' => 'integer',
            'recorded_points' => 'integer',
            'plant_age_days' => 'integer',
            'summary_stats' => 'array',
            'action_plan' => 'array',
            'completed_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<Farm, $this> */
    public function farm(): BelongsTo
    {
        return $this->belongsTo(Farm::class);
    }

    /** @return BelongsTo<Plot, $this> */
    public function plot(): BelongsTo
    {
        return $this->belongsTo(Plot::class);
    }

    /** @return BelongsTo<User, $this> */
    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /** @return HasMany<PortableSamplingPoint, $this> */
    public function points(): HasMany
    {
        return $this->hasMany(PortableSamplingPoint::class, 'session_id')->orderBy('point_number');
    }
}
