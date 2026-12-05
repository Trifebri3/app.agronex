<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;

#[Fillable([
    'title',
    'material_type',
    'category',
    'summary',
    'content',
    'author_name',
    'estimated_minutes',
    'resource_url',
    'tags',
    'views_count',
    'published_at',
])]
class EducationMaterial extends Model
{
    use HasUlids;

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'tags' => 'array',
            'estimated_minutes' => 'integer',
            'views_count' => 'integer',
            'published_at' => 'datetime',
        ];
    }
}
