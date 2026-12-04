<?php

namespace App\Services\IAM;

use App\Enums\OrganizationType;
use App\Models\Organization;
use App\Models\OrganizationUser;
use App\Models\Role;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class AuthService
{
    public function __construct(
        public RbacService $rbac,
        public AuditLogService $auditLog,
    ) {}

    /**
     * Register a new user, create their initial organization, and issue a Sanctum token.
     *
     * @param  array<string, mixed>  $data
     * @return array{user: User, organization: Organization, token: string}
     */
    public function register(array $data, Request $request): array
    {
        return DB::transaction(function () use ($data, $request): array {
            $user = User::query()->create([
                'name' => $data['name'],
                'email' => $data['email'],
                'password' => $data['password'],
                'phone' => $data['phone'] ?? null,
                'preferred_language' => $data['preferred_language'] ?? 'id',
            ]);

            $organization = Organization::query()->create([
                'name' => $data['organization_name'] ?? ('Organisasi '.$user->name),
                'organization_type' => $data['organization_type'] ?? OrganizationType::Individual->value,
                'status' => 'active',
            ]);

            $ownerRole = Role::query()->where('slug', 'org_owner')->firstOrFail();

            OrganizationUser::query()->create([
                'organization_id' => $organization->id,
                'user_id' => $user->id,
                'role_id' => $ownerRole->id,
                'status' => 'active',
            ]);

            $token = $user->createToken($data['device_name'] ?? 'agronex-pwa')->plainTextToken;

            $this->auditLog->record(
                action: 'auth.registered',
                entityType: 'user',
                entityId: $user->id,
                user: $user,
                organizationId: $organization->id,
                metadata: ['email' => $user->email],
                request: $request,
            );

            return [
                'user' => $user,
                'organization' => $organization,
                'token' => $token,
            ];
        });
    }

    /**
     * Authenticate user credentials and return a new Sanctum API token.
     *
     * @return array{user: User, token: string}
     *
     * @throws ValidationException
     */
    public function login(string $email, string $password, string $deviceName, Request $request): array
    {
        $user = User::query()->where('email', $email)->first();

        if ($user === null || ! Hash::check($password, $user->password)) {
            $this->auditLog->record(
                action: 'auth.login_failed',
                entityType: 'user',
                metadata: ['email' => $email],
                request: $request,
            );

            throw ValidationException::withMessages([
                'email' => ['Email atau kata sandi yang dimasukkan tidak sesuai.'],
            ]);
        }

        $token = $user->createToken($deviceName)->plainTextToken;

        $this->auditLog->record(
            action: 'auth.logged_in',
            entityType: 'user',
            entityId: $user->id,
            user: $user,
            metadata: ['device_name' => $deviceName],
            request: $request,
        );

        return [
            'user' => $user,
            'token' => $token,
        ];
    }

    public function logout(User $user, Request $request): void
    {
        $token = $user->currentAccessToken();
        if ($token !== null) {
            $token->delete();
        }

        $this->auditLog->record(
            action: 'auth.logged_out',
            entityType: 'user',
            entityId: $user->id,
            user: $user,
            request: $request,
        );
    }
}
