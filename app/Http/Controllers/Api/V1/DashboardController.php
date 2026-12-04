<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\CropCycleStatus;
use App\Http\Controllers\Controller;
use App\Http\Resources\CropCycleResource;
use App\Http\Resources\FarmActivityResource;
use App\Models\CropCycle;
use App\Models\CropObservation;
use App\Models\Farm;
use App\Models\FarmActivity;
use App\Models\Plot;
use App\Services\IAM\RbacService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DashboardController extends Controller
{
    public function __construct(public RbacService $rbac) {}

    public function summary(Request $request): JsonResponse
    {
        $user = $request->user();
        $orgIds = $this->rbac->accessibleOrganizationIds($user);
        $farmIds = $this->rbac->accessibleFarmIds($user);

        $farmsCount = $farmIds->count();
        $plotsCount = $farmIds->isEmpty() ? 0 : Plot::query()->whereIn('farm_id', $farmIds)->count();

        $activeCyclesQuery = CropCycle::query()
            ->whereIn('farm_id', $farmIds)
            ->where('status', CropCycleStatus::Active->value);

        $activeCyclesCount = $farmIds->isEmpty() ? 0 : (clone $activeCyclesQuery)->count();

        $observationsLast7Days = $farmIds->isEmpty()
            ? 0
            : CropObservation::query()
                ->whereHas('cropCycle', fn ($q) => $q->whereIn('farm_id', $farmIds))
                ->where('observation_date', '>=', now()->subDays(7)->toDateString())
                ->count();

        $activeCycles = $farmIds->isEmpty()
            ? collect()
            : (clone $activeCyclesQuery)
                ->with(['farm:id,name,farming_mode', 'plot:id,farm_id,name', 'crop', 'variety'])
                ->orderBy('expected_harvest_date')
                ->limit(8)
                ->get();

        $recentActivities = $farmIds->isEmpty()
            ? collect()
            : FarmActivity::query()
                ->whereIn('farm_id', $farmIds)
                ->with(['user:id,name', 'plot:id,farm_id,name'])
                ->orderByDesc('activity_date')
                ->orderByDesc('created_at')
                ->limit(8)
                ->get();

        $farmsByMode = $farmIds->isEmpty()
            ? []
            : Farm::query()
                ->whereIn('id', $farmIds)
                ->selectRaw('farming_mode, count(*) as total')
                ->groupBy('farming_mode')
                ->pluck('total', 'farming_mode')
                ->all();

        return response()->json([
            'data' => [
                'metrics' => [
                    'organizations_count' => $orgIds->count(),
                    'farms_count' => $farmsCount,
                    'plots_count' => $plotsCount,
                    'active_crop_cycles_count' => $activeCyclesCount,
                    'observations_last_7_days' => $observationsLast7Days,
                    'farms_by_mode' => $farmsByMode,
                ],
                'active_crop_cycles' => CropCycleResource::collection($activeCycles),
                'recent_activities' => FarmActivityResource::collection($recentActivities),
            ],
            'meta' => [
                'phase' => 'phase_1_foundation',
                'timestamp' => now()->toIso8601String(),
            ],
        ]);
    }
}
