<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'recommendation_id',
    'user_id',
    'action_taken',
    'implementation_date',
    'result',
    'farmer_feedback',
])]
class RecommendationFeedback extends Model
{
    use HasUlids;

    protected $table = 'recommendation_feedback';

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'action_taken' => 'boolean',
            'implementation_date' => 'date',
        ];
    }

    /** @return BelongsTo<Recommendation, $this> */
    public function recommendation(): BelongsTo
    {
        return $this->belongsTo(Recommendation::class);
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
