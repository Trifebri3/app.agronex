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
    'device_type_id',
    'device_code',
    'device_name',
    'hardware_version',
    'firmware_version',
    'connectivity_type',
    'status',
    'last_seen_at',
    'metadata',
])]
class Device extends Model
{
    use HasUlids, SoftDeletes;

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'last_seen_at' => 'datetime',
            'metadata' => 'array',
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

    /** @return BelongsTo<DeviceType, $this> */
    public function deviceType(): BelongsTo
    {
        return $this->belongsTo(DeviceType::class);
    }

    /** @return HasMany<DeviceCredential, $this> */
    public function credentials(): HasMany
    {
        return $this->hasMany(DeviceCredential::class);
    }

    /** @return HasMany<SensorMeasurement, $this> */
    public function measurements(): HasMany
    {
        return $this->hasMany(SensorMeasurement::class);
    }

    /** @return HasMany<DeviceRawPayload, $this> */
    public function rawPayloads(): HasMany
    {
        return $this->hasMany(DeviceRawPayload::class);
    }

    /** @return HasMany<DeviceCommand, $this> */
    public function commands(): HasMany
    {
        return $this->hasMany(DeviceCommand::class);
    }

    /** @return HasMany<DeviceHealthLog, $this> */
    public function healthLogs(): HasMany
    {
        return $this->hasMany(DeviceHealthLog::class);
    }
}
