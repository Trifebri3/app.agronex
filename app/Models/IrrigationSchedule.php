<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'zone_id',
    'name',
    'schedule_type',
    'start_time',
    'days_of_week',
    'duration_seconds',
    'enabled',
    'conditions',
    'fertigation_recipe',
])]
class IrrigationSchedule extends Model
{
    use HasUlids;

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'days_of_week' => 'array',
            'duration_seconds' => 'integer',
            'enabled' => 'boolean',
            'conditions' => 'array',
            'fertigation_recipe' => 'array',
        ];
    }

    /** @return BelongsTo<IrrigationZone, $this> */
    public function zone(): BelongsTo
    {
        return $this->belongsTo(IrrigationZone::class, 'zone_id');
    }
}
