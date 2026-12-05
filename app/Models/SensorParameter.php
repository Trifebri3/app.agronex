<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;

#[Fillable(['code', 'name', 'unit', 'data_type', 'min_normal', 'max_normal', 'description'])]
class SensorParameter extends Model
{
    use HasUlids;

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'min_normal' => 'float',
            'max_normal' => 'float',
        ];
    }
}
