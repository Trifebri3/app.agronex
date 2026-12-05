<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\CropCycle;
use App\Models\Expert;
use App\Models\Farm;
use App\Models\MentoringRequest;
use App\Services\Mentoring\MentoringSchedulerService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

class MentoringController extends Controller
{
    public function __construct(public MentoringSchedulerService $scheduler) {}

    public function experts(): JsonResponse
    {
        return response()->json([
            'data' => Expert::query()
                ->where('status', 'active')
                ->orderByDesc('rating')
                ->get(),
        ]);
    }

    public function index(Request $request): JsonResponse
    {
        $items = MentoringRequest::query()
            ->where('user_id', $request->user()->id)
            ->with(['expert', 'farm:id,name,location', 'cropCycle.crop:id,name'])
            ->orderByDesc('scheduled_at')
            ->limit(50)
            ->get();

        return response()->json(['data' => $items]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'farm_id' => ['nullable', 'string', 'exists:farms,id'],
            'crop_cycle_id' => ['nullable', 'string', 'exists:crop_cycles,id'],
            'expert_id' => ['nullable', 'string', 'exists:experts,id'],
            'service_mode' => ['required', 'string', Rule::in(['field_visit', 'online'])],
            'topic_category' => ['required', 'string', Rule::in(array_keys(MentoringSchedulerService::TOPIC_LABELS))],
            'title' => ['required', 'string', 'max:180'],
            'description' => ['required', 'string', 'max:2500'],
            'preferred_date' => ['nullable', 'date'],
            'location_address' => ['nullable', 'string', 'max:255'],
        ]);

        $farm = null;
        $cycle = null;

        if (! empty($validated['farm_id'])) {
            $farm = Farm::query()->findOrFail($validated['farm_id']);
            Gate::authorize('view', $farm);
        }

        if (! empty($validated['crop_cycle_id'])) {
            $cycle = CropCycle::query()->findOrFail($validated['crop_cycle_id']);
            Gate::authorize('view', $cycle);
            $farm = $farm ?? $cycle->farm;
        }

        $record = $this->scheduler->scheduleRequest($request->user(), $farm, $cycle, $validated, $request);

        return response()->json([
            'message' => 'Pengajuan pendampingan diterima dan jadwal otomatis telah dibuat.',
            'data' => $record,
        ], 201);
    }

    public function updateStatus(Request $request, MentoringRequest $mentoringRequest): JsonResponse
    {
        if ($mentoringRequest->user_id !== $request->user()->id) {
            abort(403, 'Anda tidak memiliki izin mengubah jadwal pendampingan ini.');
        }

        $validated = $request->validate([
            'status' => ['required', 'string', Rule::in(['scheduled', 'in_progress', 'completed', 'cancelled'])],
            'expert_notes' => ['nullable', 'string', 'max:1500'],
        ]);

        $mentoringRequest->update($validated);

        return response()->json([
            'message' => 'Status pendampingan berhasil diperbarui.',
            'data' => $mentoringRequest->load(['expert', 'farm:id,name,location']),
        ]);
    }
}
