<?php

namespace App\Services\IAM;

use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Http\Request;

class AuditLogService
{
    /**
     * Record an immutable audit trail entry for critical platform operations.
     *
     * @param  array<string, mixed>  $metadata
     */
    public function record(
        string $action,
        string $entityType,
        ?string $entityId = null,
        ?User $user = null,
        ?string $organizationId = null,
        ?string $farmId = null,
        array $metadata = [],
        ?Request $request = null,
    ): AuditLog {
        return AuditLog::query()->create([
            'user_id' => $user?->id,
            'organization_id' => $organizationId,
            'farm_id' => $farmId,
            'action' => $action,
            'entity_type' => $entityType,
            'entity_id' => $entityId,
            'ip_address' => $request?->ip(),
            'metadata' => $metadata,
            'created_at' => now(),
        ]);
    }
}
