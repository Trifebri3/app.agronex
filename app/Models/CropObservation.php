<?php

namespace App\Models;

use App\Enums\GrowthStage;
use App\Enums\PlantCondition;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

#[Fillable([
    'client_uuid',
    'crop_cycle_id',
    'observation_date',
    'plant_age_days',
    'observed_stage',
    'plant_condition',
    'symptoms',
    'notes',
    'created_by',
    'recorded_offline',
    'synced_at',
])]
class CropObservation extends Model
{
    use HasFactory, HasUlids, SoftDeletes;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'observation_date' => 'date',
            'plant_age_days' => 'integer',
            'observed_stage' => GrowthStage::class,
            'plant_condition' => PlantCondition::class,
            'symptoms' => 'array',
            'recorded_offline' => 'boolean',
            'synced_at' => 'datetime',
        ];
    }

    /**
     * @return BelongsTo<CropCycle, $this>
     */
    public function cropCycle(): BelongsTo
    {
        return $this->belongsTo(CropCycle::class);
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /**
     * @return HasMany<CropPhoto, $this>
     */
    public function photos(): HasMany
    {
        return $this->hasMany(CropPhoto::class, 'observation_id');
    }
}
