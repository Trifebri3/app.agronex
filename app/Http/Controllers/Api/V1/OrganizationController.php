<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Organization\StoreOrganizationRequest;
use App\Http\Resources\OrganizationResource;
use App\Models\Organization;
use App\Models\OrganizationUser;
use App\Services\IAM\OrganizationService;
use App\Services\IAM\RbacService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

class OrganizationController extends Controller
{
    public function __construct(
        public OrganizationService $organizationService,
        public RbacService $rbac,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $orgIds = $this->rbac->accessibleOrganizationIds($request->user());

        $organizations = Organization::query()
            ->whereIn('id', $orgIds)
            ->withCount(['farms', 'members'])
            ->orderBy('name')
            ->get();

        return response()->json([
            'data' => OrganizationResource::collection($organizations),
        ]);
    }

    public function store(StoreOrganizationRequest $request): JsonResponse
    {
        $organization = $this->organizationService->create(
            creator: $request->user(),
            data: $request->validated(),
            request: $request,
        );

        return response()->json([
            'message' => 'Organisasi berhasil dibuat.',
            'data' => new OrganizationResource($organization->loadCount(['farms', 'members'])),
        ], 201);
    }

    public function show(Organization $organization): JsonResponse
    {
        Gate::authorize('view', $organization);

        $organization->load(['members.user', 'members.role'])->loadCount(['farms', 'members']);

        return response()->json([
            'data' => new OrganizationResource($organization),
        ]);
    }

    public function update(StoreOrganizationRequest $request, Organization $organization): JsonResponse
    {
        Gate::authorize('update', $organization);

        $organization->fill($request->validated());
        $organization->save();

        return response()->json([
            'message' => 'Organisasi berhasil diperbarui.',
            'data' => new OrganizationResource($organization),
        ]);
    }

    public function addMember(Request $request, Organization $organization): JsonResponse
    {
        Gate::authorize('manageMembers', $organization);

        $validated = $request->validate([
            'email' => ['required', 'email:rfc'],
            'role_slug' => ['required', 'string', 'exists:roles,slug'],
        ]);

        $membership = $this->organizationService->assignMember(
            organization: $organization,
            actor: $request->user(),
            email: $validated['email'],
            roleSlug: $validated['role_slug'],
            request: $request,
        );

        return response()->json([
            'message' => 'Anggota organisasi berhasil diperbarui.',
            'data' => [
                'id' => $membership->id,
                'status' => $membership->status,
                'user' => [
                    'id' => $membership->user->id,
                    'name' => $membership->user->name,
                    'email' => $membership->user->email,
                ],
                'role' => [
                    'slug' => $membership->role->slug,
                    'name' => $membership->role->name,
                ],
            ],
        ], 201);
    }

    public function removeMember(Organization $organization, OrganizationUser $member): JsonResponse
    {
        Gate::authorize('manageMembers', $organization);

        if ($member->organization_id !== $organization->id) {
            abort(404);
        }

        $member->delete();

        return response()->json([
            'message' => 'Anggota organisasi berhasil dihapus.',
        ]);
    }
}
