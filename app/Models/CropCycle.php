<?php

namespace App\Models;

use App\Enums\CropCycleStatus;
use App\Enums\GrowthStage;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Carbon;

#[Fillable([
    'farm_id',
    'plot_id',
    'bed_id',
    'crop_id',
    'variety_id',
    'cycle_code',
    'planting_date',
    'expected_harvest_date',
    'actual_harvest_date',
    'initial_population',
    'growth_stage',
    'status',
    'notes',
])]
class CropCycle extends Model
{
    use HasFactory, HasUlids, SoftDeletes;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'planting_date' => 'date',
            'expected_harvest_date' => 'date',
            'actual_harvest_date' => 'date',
            'initial_population' => 'integer',
            'growth_stage' => GrowthStage::class,
            'status' => CropCycleStatus::class,
        ];
    }

    /**
     * Dynamically compute crop age in days from planting_date.
     *
     * @return Attribute<int, never>
     */
    protected function ageDays(): Attribute
    {
        return Attribute::get(function (): int {
            $referenceDate = $this->actual_harvest_date ?? Carbon::today();

            return $this->computeAgeAtDate($referenceDate);
        });
    }

    /**
     * Calculate plant age in days relative to a given observation or reference date.
     */
    public function computeAgeAtDate(CarbonInterface $referenceDate): int
    {
        if ($this->planting_date === null) {
            return 0;
        }

        $diff = (int) $this->planting_date->startOfDay()->diffInDays($referenceDate->copy()->startOfDay(), false);

        return max(0, $diff);
    }

    /**
     * @return BelongsTo<Farm, $this>
     */
    public function farm(): BelongsTo
    {
        return $this->belongsTo(Farm::class);
    }

    /**
     * @return BelongsTo<Plot, $this>
     */
    public function plot(): BelongsTo
    {
        return $this->belongsTo(Plot::class);
    }

    /**
     * @return BelongsTo<Bed, $this>
     */
    public function bed(): BelongsTo
    {
        return $this->belongsTo(Bed::class);
    }

    /**
     * @return BelongsTo<Crop, $this>
     */
    public function crop(): BelongsTo
    {
        return $this->belongsTo(Crop::class);
    }

    /**
     * @return BelongsTo<CropVariety, $this>
     */
    public function variety(): BelongsTo
    {
        return $this->belongsTo(CropVariety::class, 'variety_id');
    }

    /**
     * @return HasMany<CropObservation, $this>
     */
    public function observations(): HasMany
    {
        return $this->hasMany(CropObservation::class);
    }

    /**
     * @return HasMany<CropPhoto, $this>
     */
    public function photos(): HasMany
    {
        return $this->hasMany(CropPhoto::class);
    }

    /**
     * @return HasMany<FarmActivity, $this>
     */
    public function activities(): HasMany
    {
        return $this->hasMany(FarmActivity::class);
    }
}
