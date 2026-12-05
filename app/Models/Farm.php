<?php

namespace App\Models;

use App\Enums\FarmingMode;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

#[Fillable([
    'organization_id',
    'owner_id',
    'name',
    'location',
    'latitude',
    'longitude',
    'geometry',
    'area',
    'area_unit',
    'elevation',
    'description',
    'farming_mode',
    'timezone',
])]
class Farm extends Model
{
    use HasFactory, HasUlids, SoftDeletes;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'latitude' => 'float',
            'longitude' => 'float',
            'geometry' => 'array',
            'area' => 'float',
            'elevation' => 'float',
            'farming_mode' => FarmingMode::class,
        ];
    }

    /**
     * @return BelongsTo<Organization, $this>
     */
    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class);
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_id');
    }

    /**
     * @return HasMany<FarmMember, $this>
     */
    public function members(): HasMany
    {
        return $this->hasMany(FarmMember::class);
    }

    /**
     * @return HasMany<Plot, $this>
     */
    public function plots(): HasMany
    {
        return $this->hasMany(Plot::class);
    }

    /**
     * @return HasMany<CropCycle, $this>
     */
    public function cropCycles(): HasMany
    {
        return $this->hasMany(CropCycle::class);
    }

    /**
     * @return HasMany<FarmActivity, $this>
     */
    public function activities(): HasMany
    {
        return $this->hasMany(FarmActivity::class);
    }

    /**
     * @return HasMany<FarmTransaction, $this>
     */
    public function transactions(): HasMany
    {
        return $this->hasMany(FarmTransaction::class);
    }

    /**
     * @return HasMany<AuditLog, $this>
     */
    public function auditLogs(): HasMany
    {
        return $this->hasMany(AuditLog::class);
    }
}
