<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['name', 'slug', 'description', 'parent_id'])]
class KnowledgeCategory extends Model
{
    use HasUlids;

    /** @return HasMany<KnowledgeDocument, $this> */
    public function documents(): HasMany
    {
        return $this->hasMany(KnowledgeDocument::class, 'category_id');
    }
}
