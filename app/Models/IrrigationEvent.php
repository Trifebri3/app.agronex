<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'zone_id',
    'device_command_id',
    'triggered_by',
    'triggered_by_user_id',
    'action_mode',
    'start_time',
    'end_time',
    'planned_duration_seconds',
    'water_volume_liters',
    'fertigation_details',
    'status',
    'notes',
])]
class IrrigationEvent extends Model
{
    use HasUlids;

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'start_time' => 'datetime',
            'end_time' => 'datetime',
            'planned_duration_seconds' => 'integer',
            'water_volume_liters' => 'float',
            'fertigation_details' => 'array',
        ];
    }

    /** @return BelongsTo<IrrigationZone, $this> */
    public function zone(): BelongsTo
    {
        return $this->belongsTo(IrrigationZone::class, 'zone_id');
    }

    /** @return BelongsTo<User, $this> */
    public function triggeredByUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'triggered_by_user_id');
    }

    /** @return BelongsTo<DeviceCommand, $this> */
    public function deviceCommand(): BelongsTo
    {
        return $this->belongsTo(DeviceCommand::class);
    }
}
