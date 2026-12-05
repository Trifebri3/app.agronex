<?php

namespace Tests\Feature\Api\V1;

use App\Models\AuditLog;
use App\Models\User;
use App\Services\IAM\GoogleOAuthService;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class GoogleAuthTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolePermissionSeeder::class);
    }

    public function test_google_status_reports_disabled_when_credentials_are_missing(): void
    {
        config([
            'services.google.client_id' => null,
            'services.google.client_secret' => null,
        ]);

        $this->getJson('/api/v1/auth/google/status')
            ->assertOk()
            ->assertJsonPath('data.enabled', false);

        $this->getJson('/api/v1/auth/google/redirect')
            ->assertStatus(503);
    }

    public function test_google_redirect_and_callback_registers_new_user_with_organization_and_token(): void
    {
        config([
            'services.google.client_id' => 'test-google-client-id',
            'services.google.client_secret' => 'test-google-client-secret',
            'services.google.redirect' => 'http://127.0.0.1:8000/api/v1/auth/google/callback',
        ]);

        $redirectResponse = $this->get('/api/v1/auth/google/redirect');
        $redirectResponse->assertRedirect();

        $location = (string) $redirectResponse->headers->get('Location');
        $this->assertStringStartsWith(GoogleOAuthService::AUTH_URL, $location);

        parse_str((string) parse_url($location, PHP_URL_QUERY), $query);
        $this->assertNotEmpty($query['state']);
        $this->assertTrue(Cache::has('google_oauth_state:'.$query['state']));

        Http::fake([
            GoogleOAuthService::TOKEN_URL => Http::response([
                'access_token' => 'fake-google-access-token',
                'token_type' => 'Bearer',
            ], 200),
            GoogleOAuthService::USERINFO_URL => Http::response([
                'sub' => 'google-sub-123456789',
                'email' => 'petani.google@gmail.com',
                'email_verified' => true,
                'name' => 'Petani Google',
                'picture' => 'https://example.com/avatar.png',
            ], 200),
        ]);

        $callbackResponse = $this->get('/api/v1/auth/google/callback?code=fake-auth-code&state='.$query['state']);
        $callbackResponse->assertRedirect();

        $callbackLocation = (string) $callbackResponse->headers->get('Location');
        $this->assertStringContainsString('/auth/google/callback#token=', $callbackLocation);

        $this->assertDatabaseHas('users', [
            'email' => 'petani.google@gmail.com',
            'google_id' => 'google-sub-123456789',
        ]);

        $user = User::query()->where('email', 'petani.google@gmail.com')->firstOrFail();
        $this->assertSame(1, $user->organizationMemberships()->count());
        $this->assertTrue(AuditLog::query()->where('action', 'auth.google_registered')->where('user_id', $user->id)->exists());
    }

    public function test_google_callback_links_existing_user_by_email(): void
    {
        config([
            'services.google.client_id' => 'test-google-client-id',
            'services.google.client_secret' => 'test-google-client-secret',
            'services.google.redirect' => 'http://127.0.0.1:8000/api/v1/auth/google/callback',
        ]);

        $existingUser = User::factory()->create([
            'email' => 'existing@yota.id',
            'google_id' => null,
        ]);

        $state = 'valid-state-token-001';
        Cache::put("google_oauth_state:{$state}", [
            'redirect_uri' => 'http://127.0.0.1:8000/api/v1/auth/google/callback',
            'origin' => 'http://127.0.0.1:8000',
            'ip' => '127.0.0.1',
        ], now()->addMinutes(5));

        Http::fake([
            GoogleOAuthService::TOKEN_URL => Http::response(['access_token' => 'fake-token'], 200),
            GoogleOAuthService::USERINFO_URL => Http::response([
                'sub' => 'google-sub-existing',
                'email' => 'existing@yota.id',
                'email_verified' => true,
                'name' => 'Tri Existing',
            ], 200),
        ]);

        $this->get('/api/v1/auth/google/callback?code=abc&state='.$state)
            ->assertRedirect();

        $existingUser->refresh();
        $this->assertSame('google-sub-existing', $existingUser->google_id);
        $this->assertTrue(AuditLog::query()->where('action', 'auth.google_logged_in')->where('user_id', $existingUser->id)->exists());
    }

    public function test_google_callback_rejects_invalid_state(): void
    {
        config([
            'services.google.client_id' => 'test-google-client-id',
            'services.google.client_secret' => 'test-google-client-secret',
        ]);

        $response = $this->get('/api/v1/auth/google/callback?code=abc&state=invalid-state');
        $response->assertRedirect();
        $this->assertStringContainsString('/login?google_error=', (string) $response->headers->get('Location'));
    }
}
