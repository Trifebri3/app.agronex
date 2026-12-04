<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Sync\OfflineSyncBatchRequest;
use App\Services\Sync\OfflineSyncService;
use Illuminate\Http\JsonResponse;

class OfflineSyncController extends Controller
{
    public function __construct(public OfflineSyncService $syncService) {}

    public function syncBatch(OfflineSyncBatchRequest $request): JsonResponse
    {
        $results = $this->syncService->processBatch(
            user: $request->user(),
            items: $request->validated('items'),
            request: $request,
        );

        return response()->json([
            'message' => 'Batch sinkronisasi offline berhasil diproses.',
            'data' => [
                'results' => $results,
            ],
            'meta' => [
                'processed_at' => now()->toIso8601String(),
            ],
        ]);
    }
}
