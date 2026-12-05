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
    'device_id',
    'name',
    'irrigation_type',
    'status',
    'max_duration_seconds',
    'manual_override_enabled',
    'safety_limits',
])]
class IrrigationSystem extends Model
{
    use HasUlids, SoftDeletes;

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'max_duration_seconds' => 'integer',
            'manual_override_enabled' => 'boolean',
            'safety_limits' => 'array',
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

    /** @return BelongsTo<Device, $this> */
    public function device(): BelongsTo
    {
        return $this->belongsTo(Device::class);
    }

    /** @return HasMany<IrrigationZone, $this> */
    public function zones(): HasMany
    {
        return $this->hasMany(IrrigationZone::class);
    }
}
