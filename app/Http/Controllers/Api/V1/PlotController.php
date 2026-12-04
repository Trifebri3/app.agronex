<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Farm\StoreBedRequest;
use App\Http\Requests\Farm\StorePlotRequest;
use App\Http\Resources\BedResource;
use App\Http\Resources\PlotResource;
use App\Models\Bed;
use App\Models\Farm;
use App\Models\Plot;
use App\Services\IAM\AuditLogService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

class PlotController extends Controller
{
    public function __construct(public AuditLogService $auditLog) {}

    public function index(Farm $farm): JsonResponse
    {
        Gate::authorize('view', $farm);

        $plots = $farm->plots()
            ->with('beds')
            ->withCount(['beds', 'cropCycles'])
            ->orderBy('name')
            ->get();

        return response()->json([
            'data' => PlotResource::collection($plots),
        ]);
    }

    public function store(StorePlotRequest $request, Farm $farm): JsonResponse
    {
        Gate::authorize('managePlots', $farm);

        $plot = $farm->plots()->create($request->validated());

        $this->auditLog->record(
            action: 'plot.created',
            entityType: 'plot',
            entityId: $plot->id,
            user: $request->user(),
            organizationId: $farm->organization_id,
            farmId: $farm->id,
            metadata: ['name' => $plot->name],
            request: $request,
        );

        return response()->json([
            'message' => 'Plot berhasil dibuat.',
            'data' => new PlotResource($plot->load('beds')),
        ], 201);
    }

    public function show(Plot $plot): JsonResponse
    {
        Gate::authorize('view', $plot);

        $plot->load('beds')->loadCount(['beds', 'cropCycles']);

        return response()->json([
            'data' => new PlotResource($plot),
        ]);
    }

    public function update(StorePlotRequest $request, Plot $plot): JsonResponse
    {
        Gate::authorize('update', $plot);

        $plot->fill($request->validated());
        $plot->save();

        return response()->json([
            'message' => 'Plot berhasil diperbarui.',
            'data' => new PlotResource($plot->load('beds')),
        ]);
    }

    public function destroy(Request $request, Plot $plot): JsonResponse
    {
        Gate::authorize('delete', $plot);

        $plot->delete();

        $this->auditLog->record(
            action: 'plot.deleted',
            entityType: 'plot',
            entityId: $plot->id,
            user: $request->user(),
            organizationId: $plot->farm->organization_id,
            farmId: $plot->farm_id,
            metadata: ['name' => $plot->name],
            request: $request,
        );

        return response()->json([
            'message' => 'Plot berhasil diarsipkan.',
        ]);
    }

    public function beds(Plot $plot): JsonResponse
    {
        Gate::authorize('view', $plot);

        return response()->json([
            'data' => BedResource::collection($plot->beds()->orderBy('name')->get()),
        ]);
    }

    public function storeBed(StoreBedRequest $request, Plot $plot): JsonResponse
    {
        Gate::authorize('update', $plot);

        $bed = $plot->beds()->create($request->validated());

        return response()->json([
            'message' => 'Bedengan berhasil dibuat.',
            'data' => new BedResource($bed),
        ], 201);
    }

    public function updateBed(StoreBedRequest $request, Bed $bed): JsonResponse
    {
        Gate::authorize('update', $bed);

        $bed->fill($request->validated());
        $bed->save();

        return response()->json([
            'message' => 'Bedengan berhasil diperbarui.',
            'data' => new BedResource($bed),
        ]);
    }

    public function destroyBed(Bed $bed): JsonResponse
    {
        Gate::authorize('delete', $bed);

        $bed->delete();

        return response()->json([
            'message' => 'Bedengan berhasil diarsipkan.',
        ]);
    }
}
