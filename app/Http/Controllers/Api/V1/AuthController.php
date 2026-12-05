<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\LoginRequest;
use App\Http\Requests\Auth\RegisterRequest;
use App\Http\Requests\Auth\UpdateProfileRequest;
use App\Http\Resources\OrganizationResource;
use App\Http\Resources\UserResource;
use App\Models\User;
use App\Services\IAM\AuthService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AuthController extends Controller
{
    public function __construct(public AuthService $authService) {}

    public function register(RegisterRequest $request): JsonResponse
    {
        $result = $this->authService->register($request->validated(), $request);

        return response()->json([
            'message' => 'Akun berhasil didaftarkan.',
            'data' => [
                'user' => new UserResource($result['user']),
                'organization' => new OrganizationResource($result['organization']),
                'token' => $result['token'],
            ],
        ], 201);
    }

    public function login(LoginRequest $request): JsonResponse
    {
        $validated = $request->validated();
        $result = $this->authService->login(
            email: $validated['email'],
            password: $validated['password'],
            deviceName: $validated['device_name'] ?? 'agronex-pwa',
            request: $request,
        );

        return response()->json([
            'message' => 'Berhasil masuk ke akun AGRONEX.',
            'data' => [
                'user' => new UserResource($result['user']),
                'token' => $result['token'],
            ],
        ]);
    }

    /**
     * Public Stay-Screen / Kiosk showcase bypass into dedicated dummy1 demo workspace.
     */
    public function showcaseBypass(Request $request): JsonResponse
    {
        $demoUser = User::query()
            ->whereIn('email', ['dummy1@agronex.id', 'demo@agronex.id'])
            ->orderByRaw("CASE WHEN email = 'dummy1@agronex.id' THEN 0 ELSE 1 END")
            ->first();

        if ($demoUser === null) {
            return response()->json([
                'message' => 'Akun demo publik (dummy1@agronex.id) belum tersedia.',
            ], 404);
        }

        $token = $demoUser->createToken('agronex-stay-screen')->plainTextToken;

        return response()->json([
            'message' => 'Mode Stay Screen publik aktif menggunakan akun showcase dummy1.',
            'data' => [
                'user' => new UserResource($demoUser),
                'token' => $token,
            ],
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        $this->authService->logout($request->user(), $request);

        return response()->json([
            'message' => 'Berhasil keluar dari sesi.',
        ]);
    }

    public function me(Request $request): JsonResponse
    {
        $user = $request->user()->load([
            'organizationMemberships.organization',
            'organizationMemberships.role',
            'farmMemberships.farm',
            'farmMemberships.role',
        ]);

        return response()->json([
            'data' => [
                'user' => new UserResource($user),
                'organizations' => $user->organizationMemberships
                    ->where('status', 'active')
                    ->values()
                    ->map(fn ($membership): array => [
                        'id' => $membership->organization->id,
                        'name' => $membership->organization->name,
                        'organization_type' => $membership->organization->organization_type?->value,
                        'role' => [
                            'slug' => $membership->role->slug,
                            'name' => $membership->role->name,
                        ],
                    ]),
                'farm_memberships' => $user->farmMemberships
                    ->where('status', 'active')
                    ->filter(fn ($m): bool => $m->farm !== null)
                    ->values()
                    ->map(fn ($membership): array => [
                        'farm_id' => $membership->farm_id,
                        'farm_name' => $membership->farm->name,
                        'role' => [
                            'slug' => $membership->role->slug,
                            'name' => $membership->role->name,
                        ],
                    ]),
            ],
        ]);
    }

    public function updateProfile(UpdateProfileRequest $request): JsonResponse
    {
        $user = $request->user();
        $user->fill($request->validated());
        $user->save();

        return response()->json([
            'message' => 'Profil berhasil diperbarui.',
            'data' => new UserResource($user),
        ]);
    }
}
