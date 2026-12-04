<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\CropCycleStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Farm\StoreFarmActivityRequest;
use App\Http\Requests\Farm\StoreFarmRequest;
use App\Http\Requests\Farm\UpdateFarmRequest;
use App\Http\Resources\AuditLogResource;
use App\Http\Resources\FarmActivityResource;
use App\Http\Resources\FarmResource;
use App\Models\Farm;
use App\Models\FarmMember;
use App\Models\Organization;
use App\Services\Farm\FarmService;
use App\Services\IAM\RbacService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

class FarmController extends Controller
{
    public function __construct(
        public FarmService $farmService,
        public RbacService $rbac,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $farmIds = $this->rbac->accessibleFarmIds($request->user());

        $query = Farm::query()
            ->whereIn('id', $farmIds)
            ->with(['organization:id,name,organization_type', 'owner:id,name,email'])
            ->withCount([
                'plots',
                'cropCycles',
                'cropCycles as active_crop_cycles_count' => fn ($q) => $q->where('status', CropCycleStatus::Active->value),
            ])
            ->orderBy('name');

        if ($request->filled('organization_id')) {
            $query->where('organization_id', (string) $request->string('organization_id'));
        }

        return response()->json([
            'data' => FarmResource::collection($query->get()),
        ]);
    }

    public function store(StoreFarmRequest $request): JsonResponse
    {
        $validated = $request->validated();
        $organization = Organization::query()->findOrFail($validated['organization_id']);

        Gate::authorize('createFarm', $organization);

        $farm = $this->farmService->create($request->user(), $validated, $request);
        $farm->load(['organization', 'owner'])->loadCount(['plots', 'cropCycles']);

        return response()->json([
            'message' => 'Lahan/kebun berhasil dibuat.',
            'data' => new FarmResource($farm),
        ], 201);
    }

    public function show(Farm $farm): JsonResponse
    {
        Gate::authorize('view', $farm);

        $farm->load(['organization', 'owner', 'plots.beds'])
            ->loadCount([
                'plots',
                'cropCycles',
                'cropCycles as active_crop_cycles_count' => fn ($q) => $q->where('status', CropCycleStatus::Active->value),
            ]);

        return response()->json([
            'data' => new FarmResource($farm),
        ]);
    }

    public function update(UpdateFarmRequest $request, Farm $farm): JsonResponse
    {
        Gate::authorize('update', $farm);

        $updated = $this->farmService->update($farm, $request->user(), $request->validated(), $request);

        return response()->json([
            'message' => 'Data lahan berhasil diperbarui.',
            'data' => new FarmResource($updated),
        ]);
    }

    public function destroy(Request $request, Farm $farm): JsonResponse
    {
        Gate::authorize('delete', $farm);

        $this->farmService->delete($farm, $request->user(), $request);

        return response()->json([
            'message' => 'Lahan berhasil diarsipkan.',
        ]);
    }

    public function members(Farm $farm): JsonResponse
    {
        Gate::authorize('view', $farm);

        $members = $farm->members()->with(['user', 'role'])->orderByDesc('joined_at')->get();

        return response()->json([
            'data' => $members->map(fn (FarmMember $member): array => [
                'id' => $member->id,
                'status' => $member->status,
                'joined_at' => $member->joined_at?->toIso8601String(),
                'user' => [
                    'id' => $member->user->id,
                    'name' => $member->user->name,
                    'email' => $member->user->email,
                ],
                'role' => [
                    'id' => $member->role->id,
                    'slug' => $member->role->slug,
                    'name' => $member->role->name,
                ],
            ]),
        ]);
    }

    public function addMember(Request $request, Farm $farm): JsonResponse
    {
        Gate::authorize('manageMembers', $farm);

        $validated = $request->validate([
            'email' => ['required', 'email:rfc'],
            'role_slug' => ['required', 'string', 'exists:roles,slug'],
        ]);

        $member = $this->farmService->assignMember(
            farm: $farm,
            actor: $request->user(),
            email: $validated['email'],
            roleSlug: $validated['role_slug'],
            request: $request,
        );

        return response()->json([
            'message' => 'Anggota lahan berhasil ditambahkan.',
            'data' => [
                'id' => $member->id,
                'user' => [
                    'id' => $member->user->id,
                    'name' => $member->user->name,
                    'email' => $member->user->email,
                ],
                'role' => [
                    'slug' => $member->role->slug,
                    'name' => $member->role->name,
                ],
            ],
        ], 201);
    }

    public function removeMember(Farm $farm, FarmMember $member): JsonResponse
    {
        Gate::authorize('manageMembers', $farm);

        if ($member->farm_id !== $farm->id) {
            abort(404);
        }

        $member->delete();

        return response()->json([
            'message' => 'Anggota lahan berhasil dihapus.',
        ]);
    }

    public function activities(Farm $farm): JsonResponse
    {
        Gate::authorize('view', $farm);

        $activities = $farm->activities()
            ->with(['user', 'plot'])
            ->orderByDesc('activity_date')
            ->orderByDesc('created_at')
            ->limit(100)
            ->get();

        return response()->json([
            'data' => FarmActivityResource::collection($activities),
        ]);
    }

    public function storeActivity(StoreFarmActivityRequest $request, Farm $farm): JsonResponse
    {
        Gate::authorize('logActivity', $farm);

        $activity = $this->farmService->logActivity($farm, $request->user(), $request->validated(), $request);
        $activity->load(['user', 'plot']);

        return response()->json([
            'message' => 'Aktivitas lapangan berhasil dicatat.',
            'data' => new FarmActivityResource($activity),
        ], 201);
    }

    public function auditLogs(Farm $farm): JsonResponse
    {
        Gate::authorize('viewAuditLogs', $farm);

        $logs = $farm->auditLogs()
            ->with('user')
            ->orderByDesc('created_at')
            ->limit(100)
            ->get();

        return response()->json([
            'data' => AuditLogResource::collection($logs),
        ]);
    }
}
