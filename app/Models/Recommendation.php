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
    'crop_cycle_id',
    'ai_run_id',
    'created_by',
    'title',
    'mode',
    'condition_summary',
    'analysis',
    'structured_output',
    'risk_level',
    'recommendation_type',
    'status',
    'confidence_level',
    'human_validation_required',
])]
class Recommendation extends Model
{
    use HasUlids, SoftDeletes;

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'analysis' => 'array',
            'structured_output' => 'array',
            'human_validation_required' => 'boolean',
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

    /** @return BelongsTo<CropCycle, $this> */
    public function cropCycle(): BelongsTo
    {
        return $this->belongsTo(CropCycle::class);
    }

    /** @return HasMany<RecommendationAction, $this> */
    public function actions(): HasMany
    {
        return $this->hasMany(RecommendationAction::class);
    }

    /** @return HasMany<RecommendationEvidence, $this> */
    public function evidence(): HasMany
    {
        return $this->hasMany(RecommendationEvidence::class);
    }

    /** @return HasMany<RecommendationFeedback, $this> */
    public function feedback(): HasMany
    {
        return $this->hasMany(RecommendationFeedback::class);
    }
}
