<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Crop\StoreCropCycleRequest;
use App\Http\Requests\Crop\StoreCropObservationRequest;
use App\Http\Requests\Crop\StoreCropPhotoRequest;
use App\Http\Requests\Crop\UpdateCropCycleRequest;
use App\Http\Resources\CropCycleResource;
use App\Http\Resources\CropObservationResource;
use App\Http\Resources\CropPhotoResource;
use App\Models\CropCycle;
use App\Models\Farm;
use App\Services\Crop\CropCycleService;
use App\Services\IAM\RbacService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

class CropCycleController extends Controller
{
    public function __construct(
        public CropCycleService $cropCycleService,
        public RbacService $rbac,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $farmIds = $this->rbac->accessibleFarmIds($request->user());

        $query = CropCycle::query()
            ->whereIn('farm_id', $farmIds)
            ->with(['farm:id,name,farming_mode', 'plot:id,farm_id,name', 'bed:id,plot_id,name', 'crop', 'variety'])
            ->withCount(['observations', 'photos'])
            ->orderByDesc('planting_date');

        if ($request->filled('farm_id')) {
            $query->where('farm_id', (string) $request->string('farm_id'));
        }

        if ($request->filled('status')) {
            $query->where('status', (string) $request->string('status'));
        }

        if ($request->filled('plot_id')) {
            $query->where('plot_id', (string) $request->string('plot_id'));
        }

        return response()->json([
            'data' => CropCycleResource::collection($query->get()),
        ]);
    }

    public function indexByFarm(Request $request, Farm $farm): JsonResponse
    {
        Gate::authorize('view', $farm);

        $query = $farm->cropCycles()
            ->with(['plot:id,farm_id,name', 'bed:id,plot_id,name', 'crop', 'variety'])
            ->withCount(['observations', 'photos'])
            ->orderByDesc('planting_date');

        if ($request->filled('status')) {
            $query->where('status', (string) $request->string('status'));
        }

        return response()->json([
            'data' => CropCycleResource::collection($query->get()),
        ]);
    }

    public function store(StoreCropCycleRequest $request): JsonResponse
    {
        $validated = $request->validated();
        $farm = Farm::query()->findOrFail($validated['farm_id']);

        Gate::authorize('manageCrops', $farm);

        $cycle = $this->cropCycleService->create($farm, $request->user(), $validated, $request);

        return response()->json([
            'message' => 'Siklus tanam berhasil dimulai.',
            'data' => new CropCycleResource($cycle),
        ], 201);
    }

    public function show(CropCycle $cropCycle): JsonResponse
    {
        Gate::authorize('view', $cropCycle);

        $cropCycle->load([
            'farm',
            'plot',
            'bed',
            'crop',
            'variety',
            'observations' => fn ($q) => $q->with('creator')->orderByDesc('observation_date')->orderByDesc('created_at'),
            'photos' => fn ($q) => $q->with('media')->orderByDesc('captured_at'),
        ])->loadCount(['observations', 'photos']);

        return response()->json([
            'data' => new CropCycleResource($cropCycle),
        ]);
    }

    public function update(UpdateCropCycleRequest $request, CropCycle $cropCycle): JsonResponse
    {
        Gate::authorize('update', $cropCycle);

        $updated = $this->cropCycleService->update($cropCycle, $request->user(), $request->validated(), $request);

        return response()->json([
            'message' => 'Siklus tanam berhasil diperbarui.',
            'data' => new CropCycleResource($updated),
        ]);
    }

    public function destroy(CropCycle $cropCycle): JsonResponse
    {
        Gate::authorize('delete', $cropCycle);

        $cropCycle->delete();

        return response()->json([
            'message' => 'Siklus tanam berhasil diarsipkan.',
        ]);
    }

    public function observations(CropCycle $cropCycle): JsonResponse
    {
        Gate::authorize('view', $cropCycle);

        $observations = $cropCycle->observations()
            ->with('creator')
            ->orderByDesc('observation_date')
            ->orderByDesc('created_at')
            ->get();

        return response()->json([
            'data' => CropObservationResource::collection($observations),
        ]);
    }

    public function storeObservation(StoreCropObservationRequest $request, CropCycle $cropCycle): JsonResponse
    {
        Gate::authorize('recordObservation', $cropCycle);

        $observation = $this->cropCycleService->recordObservation(
            cropCycle: $cropCycle,
            actor: $request->user(),
            data: $request->validated(),
            request: $request,
        );

        return response()->json([
            'message' => 'Observasi tanaman berhasil dicatat.',
            'data' => new CropObservationResource($observation),
        ], 201);
    }

    public function photos(CropCycle $cropCycle): JsonResponse
    {
        Gate::authorize('view', $cropCycle);

        $photos = $cropCycle->photos()
            ->with('media')
            ->orderByDesc('captured_at')
            ->get();

        return response()->json([
            'data' => CropPhotoResource::collection($photos),
        ]);
    }

    public function storePhoto(StoreCropPhotoRequest $request, CropCycle $cropCycle): JsonResponse
    {
        Gate::authorize('uploadPhoto', $cropCycle);

        $photo = $this->cropCycleService->uploadPhoto(
            cropCycle: $cropCycle,
            actor: $request->user(),
            photo: $request->file('photo'),
            data: $request->validated(),
            request: $request,
        );

        return response()->json([
            'message' => 'Foto tanaman berhasil diunggah.',
            'data' => new CropPhotoResource($photo),
        ], 201);
    }
}
