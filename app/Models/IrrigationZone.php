<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

#[Fillable(['irrigation_system_id', 'name', 'valve_device_id', 'area', 'crop_cycle_id', 'status'])]
class IrrigationZone extends Model
{
    use HasUlids, SoftDeletes;

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'area' => 'float',
        ];
    }

    /** @return BelongsTo<IrrigationSystem, $this> */
    public function system(): BelongsTo
    {
        return $this->belongsTo(IrrigationSystem::class, 'irrigation_system_id');
    }

    /** @return BelongsTo<Device, $this> */
    public function valveDevice(): BelongsTo
    {
        return $this->belongsTo(Device::class, 'valve_device_id');
    }

    /** @return BelongsTo<CropCycle, $this> */
    public function cropCycle(): BelongsTo
    {
        return $this->belongsTo(CropCycle::class);
    }

    /** @return HasMany<IrrigationSchedule, $this> */
    public function schedules(): HasMany
    {
        return $this->hasMany(IrrigationSchedule::class, 'zone_id');
    }

    /** @return HasMany<IrrigationEvent, $this> */
    public function events(): HasMany
    {
        return $this->hasMany(IrrigationEvent::class, 'zone_id');
    }
}
