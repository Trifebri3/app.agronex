<?php

namespace App\Services\IAM;

use App\Enums\OrganizationType;
use App\Models\Organization;
use App\Models\OrganizationUser;
use App\Models\Role;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use RuntimeException;

class GoogleOAuthService
{
    public const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';

    public const TOKEN_URL = 'https://oauth2.googleapis.com/token';

    public const USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo';

    public function __construct(public AuditLogService $auditLog) {}

    public function isConfigured(): bool
    {
        return filled(config('services.google.client_id'))
            && filled(config('services.google.client_secret'));
    }

    public function resolveRedirectUri(Request $request): string
    {
        $configured = config('services.google.redirect');
        if (is_string($configured) && trim($configured) !== '') {
            return $configured;
        }

        return rtrim($request->getSchemeAndHttpHost(), '/').'/api/v1/auth/google/callback';
    }

    /**
     * Build the Google OAuth 2.0 authorization URL with a one-time CSRF state token.
     */
    public function buildAuthorizationUrl(Request $request): string
    {
        if (! $this->isConfigured()) {
            throw new RuntimeException('Integrasi Google OAuth belum dikonfigurasi. Lengkapi GOOGLE_CLIENT_ID dan GOOGLE_CLIENT_SECRET di file .env.');
        }

        $state = Str::random(48);
        $redirectUri = $this->resolveRedirectUri($request);

        Cache::put("google_oauth_state:{$state}", [
            'redirect_uri' => $redirectUri,
            'origin' => rtrim($request->getSchemeAndHttpHost(), '/'),
            'ip' => $request->ip(),
        ], now()->addMinutes(10));

        $query = http_build_query([
            'client_id' => config('services.google.client_id'),
            'redirect_uri' => $redirectUri,
            'response_type' => 'code',
            'scope' => 'openid email profile',
            'state' => $state,
            'access_type' => 'online',
            'prompt' => 'select_account',
        ]);

        return self::AUTH_URL.'?'.$query;
    }

    /**
     * Exchange OAuth authorization code with Google, upsert the AGRONEX user, and issue a Sanctum token.
     *
     * @return array{user: User, token: string, is_new_user: bool, origin: string}
     */
    public function handleCallback(string $code, string $state, Request $request): array
    {
        if (! $this->isConfigured()) {
            throw new RuntimeException('Integrasi Google OAuth belum dikonfigurasi pada server.');
        }

        /** @var array{redirect_uri: string, origin: string, ip: ?string}|null $statePayload */
        $statePayload = Cache::pull("google_oauth_state:{$state}");
        if ($statePayload === null) {
            throw new RuntimeException('Sesi autentikasi Google tidak valid atau telah kedaluwarsa. Silakan coba masuk kembali.');
        }

        $tokenResponse = Http::asForm()
            ->timeout(15)
            ->post(self::TOKEN_URL, [
                'code' => $code,
                'client_id' => config('services.google.client_id'),
                'client_secret' => config('services.google.client_secret'),
                'redirect_uri' => $statePayload['redirect_uri'],
                'grant_type' => 'authorization_code',
            ]);

        if (! $tokenResponse->successful() || blank($tokenResponse->json('access_token'))) {
            throw new RuntimeException('Gagal menukar kode otorisasi dengan Google. Pastikan konfigurasi OAuth dan Redirect URI sesuai.');
        }

        $accessToken = (string) $tokenResponse->json('access_token');

        $profileResponse = Http::withToken($accessToken)
            ->timeout(15)
            ->get(self::USERINFO_URL);

        if (! $profileResponse->successful()) {
            throw new RuntimeException('Gagal mengambil data profil dari akun Google Anda.');
        }

        $googleId = (string) $profileResponse->json('sub', '');
        $email = strtolower(trim((string) $profileResponse->json('email', '')));
        $emailVerified = (bool) $profileResponse->json('email_verified', false);
        $name = trim((string) $profileResponse->json('name', '')) ?: Str::before($email, '@');
        $avatar = $profileResponse->json('picture');

        if ($googleId === '' || $email === '' || ! $emailVerified) {
            throw new RuntimeException('Akun Google harus memiliki alamat email yang terverifikasi.');
        }

        return DB::transaction(function () use ($googleId, $email, $name, $avatar, $statePayload, $request): array {
            $user = User::query()
                ->where('google_id', $googleId)
                ->orWhere('email', $email)
                ->first();

            $isNewUser = false;

            if ($user === null) {
                $isNewUser = true;

                $user = User::query()->create([
                    'name' => $name,
                    'email' => $email,
                    'google_id' => $googleId,
                    'avatar' => is_string($avatar) ? $avatar : null,
                    'preferred_language' => 'id',
                    'password' => Str::password(48),
                    'email_verified_at' => now(),
                ]);

                $organization = Organization::query()->create([
                    'name' => 'Organisasi '.$user->name,
                    'organization_type' => OrganizationType::Individual->value,
                    'status' => 'active',
                ]);

                $ownerRole = Role::query()->where('slug', 'org_owner')->firstOrFail();

                OrganizationUser::query()->create([
                    'organization_id' => $organization->id,
                    'user_id' => $user->id,
                    'role_id' => $ownerRole->id,
                    'status' => 'active',
                ]);

                $this->auditLog->record(
                    action: 'auth.google_registered',
                    entityType: 'user',
                    entityId: $user->id,
                    user: $user,
                    organizationId: $organization->id,
                    metadata: ['email' => $user->email],
                    request: $request,
                );
            } else {
                $updates = [];
                if ($user->google_id === null) {
                    $updates['google_id'] = $googleId;
                }
                if ($user->avatar === null && is_string($avatar)) {
                    $updates['avatar'] = $avatar;
                }
                if ($user->email_verified_at === null) {
                    $updates['email_verified_at'] = now();
                }
                if ($updates !== []) {
                    $user->fill($updates);
                    $user->save();
                }

                $this->auditLog->record(
                    action: 'auth.google_logged_in',
                    entityType: 'user',
                    entityId: $user->id,
                    user: $user,
                    metadata: ['email' => $user->email],
                    request: $request,
                );
            }

            $sanctumToken = $user->createToken('agronex-pwa-google')->plainTextToken;

            return [
                'user' => $user,
                'token' => $sanctumToken,
                'is_new_user' => $isNewUser,
                'origin' => $statePayload['origin'],
            ];
        });
    }
}
