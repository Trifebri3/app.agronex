<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Farm;
use App\Models\Plot;
use App\Models\PortableSamplingPoint;
use App\Models\PortableSamplingSession;
use App\Services\Decision\PortableSamplingService;
use App\Services\Decision\QuickFieldDecisionService;
use App\Services\IAM\RbacService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

class FieldDecisionController extends Controller
{
    public function __construct(
        public QuickFieldDecisionService $quickDecision,
        public PortableSamplingService $portableSampling,
        public RbacService $rbac,
    ) {}

    /**
     * Super-simple instant decision: input crop + age + farm/plot -> concrete grams of fertilizer, land, water, env, organic & regenerative actions.
     */
    public function quickEvaluate(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'farm_id' => ['required', 'string', 'exists:farms,id'],
            'plot_id' => ['nullable', 'string', 'exists:plots,id'],
            'crop_name' => ['required', 'string', 'max:100'],
            'age_value' => ['required', 'integer', 'min:0', 'max:1000'],
            'age_unit' => ['required', 'string', Rule::in(['weeks', 'days'])],
            'plant_count' => ['nullable', 'integer', 'min:1', 'max:1000000'],
        ]);

        $farm = Farm::query()->findOrFail($validated['farm_id']);
        Gate::authorize('view', $farm);

        $plot = null;
        if (! empty($validated['plot_id'])) {
            $plot = Plot::query()->where('farm_id', $farm->id)->findOrFail($validated['plot_id']);
        }

        $result = $this->quickDecision->evaluate($farm, $plot, $validated);

        return response()->json([
            'message' => 'Keputusan cepat berhasil diolah dari seluruh data sensor.',
            'data' => $result,
        ]);
    }

    public function sessions(Request $request): JsonResponse
    {
        $farmIds = $this->rbac->accessibleFarmIds($request->user());

        $query = PortableSamplingSession::query()
            ->whereIn('farm_id', $farmIds)
            ->with(['farm:id,name', 'plot:id,name,geometry', 'points'])
            ->orderByDesc('updated_at');

        if ($request->filled('farm_id')) {
            $query->where('farm_id', (string) $request->string('farm_id'));
        }

        if ($request->filled('sensor_domain')) {
            $query->where('sensor_domain', (string) $request->string('sensor_domain'));
        }

        return response()->json(['data' => $query->limit(30)->get()]);
    }

    public function createSession(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'farm_id' => ['required', 'string', 'exists:farms,id'],
            'plot_id' => ['nullable', 'string', 'exists:plots,id'],
            'sensor_domain' => ['required', 'string', Rule::in(['soil', 'water', 'environment'])],
            'sampling_pattern' => ['required', 'string', Rule::in(array_keys(PortableSamplingService::PATTERNS))],
            'title' => ['nullable', 'string', 'max:160'],
            'crop_name' => ['nullable', 'string', 'max:100'],
            'plant_age_days' => ['nullable', 'integer', 'min:0', 'max:1000'],
        ]);

        $farm = Farm::query()->findOrFail($validated['farm_id']);
        Gate::authorize('logActivity', $farm);

        $plot = null;
        if (! empty($validated['plot_id'])) {
            $plot = Plot::query()->where('farm_id', $farm->id)->findOrFail($validated['plot_id']);
        }

        $session = $this->portableSampling->createSession($farm, $plot, $request->user(), $validated, $request);

        return response()->json([
            'message' => "Titik sampel {$session->target_points} lokasi berhasil direkomendasikan dan ditandai di sistem.",
            'data' => $session,
        ], 201);
    }

    public function recordPoint(Request $request, PortableSamplingPoint $point): JsonResponse
    {
        Gate::authorize('logActivity', $point->session->farm);

        $validated = $request->validate([
            'readings' => ['required', 'array', 'min:1'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $session = $this->portableSampling->recordPoint($point, $validated['readings'], $validated['notes'] ?? null);

        return response()->json([
            'message' => "Data titik {$point->point_label} berhasil dicatat dan analisa blok diperbarui.",
            'data' => $session,
        ]);
    }

    public function batchRecordPoints(Request $request, PortableSamplingSession $session): JsonResponse
    {
        Gate::authorize('logActivity', $session->farm);

        $validated = $request->validate([
            'points' => ['required', 'array', 'min:1'],
            'points.*.point_number' => ['required', 'integer', 'min:1'],
            'points.*.readings' => ['required', 'array', 'min:1'],
            'points.*.notes' => ['nullable', 'string', 'max:500'],
        ]);

        $updated = $this->portableSampling->batchRecordPoints($session, $validated['points']);

        return response()->json([
            'message' => 'Seluruh titik sampel berhasil direkam dan diolah menjadi keputusan blok.',
            'data' => $updated,
        ]);
    }
}
