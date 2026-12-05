<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'recommendation_id',
    'knowledge_document_id',
    'sensor_measurement_reference',
    'evidence_type',
    'excerpt',
    'relevance_score',
])]
class RecommendationEvidence extends Model
{
    use HasUlids;

    protected $table = 'recommendation_evidence';

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'sensor_measurement_reference' => 'array',
            'relevance_score' => 'float',
        ];
    }

    /** @return BelongsTo<Recommendation, $this> */
    public function recommendation(): BelongsTo
    {
        return $this->belongsTo(Recommendation::class);
    }

    /** @return BelongsTo<KnowledgeDocument, $this> */
    public function knowledgeDocument(): BelongsTo
    {
        return $this->belongsTo(KnowledgeDocument::class, 'knowledge_document_id');
    }
}
