<?php

namespace Tests\Feature\Api\V1;

use App\Models\AuditLog;
use App\Models\User;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AuthTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolePermissionSeeder::class);
    }

    public function test_user_can_register_and_receives_initial_organization_and_token(): void
    {
        $response = $this->postJson('/api/v1/auth/register', [
            'name' => 'Siti Rahma',
            'email' => 'siti@agronex.id',
            'password' => 'SecretPass123!',
            'password_confirmation' => 'SecretPass123!',
            'organization_name' => 'Koperasi Tani Mandiri',
            'organization_type' => 'cooperative',
        ]);

        $response->assertCreated()
            ->assertJsonStructure([
                'message',
                'data' => [
                    'user' => ['id', 'name', 'email'],
                    'organization' => ['id', 'name', 'organization_type'],
                    'token',
                ],
            ]);

        $this->assertDatabaseHas('users', ['email' => 'siti@agronex.id']);
        $this->assertDatabaseHas('organizations', ['name' => 'Koperasi Tani Mandiri']);
        $this->assertDatabaseHas('audit_logs', ['action' => 'auth.registered']);
    }

    public function test_user_can_login_fetch_profile_and_logout(): void
    {
        $this->postJson('/api/v1/auth/register', [
            'name' => 'Budi Santoso',
            'email' => 'budi@agronex.id',
            'password' => 'StrongPass99!',
            'password_confirmation' => 'StrongPass99!',
        ])->assertCreated();

        $login = $this->postJson('/api/v1/auth/login', [
            'email' => 'budi@agronex.id',
            'password' => 'StrongPass99!',
        ])->assertOk();

        $token = $login->json('data.token');
        $this->assertNotEmpty($token);

        $this->withToken($token)
            ->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('data.user.email', 'budi@agronex.id')
            ->assertJsonCount(1, 'data.organizations');

        $this->withToken($token)
            ->putJson('/api/v1/auth/profile', [
                'name' => 'Budi Santoso Updated',
                'phone' => '+628123456789',
                'preferred_language' => 'en',
            ])
            ->assertOk()
            ->assertJsonPath('data.name', 'Budi Santoso Updated');

        $this->withToken($token)
            ->postJson('/api/v1/auth/logout')
            ->assertOk();

        $this->assertTrue(AuditLog::query()->where('action', 'auth.logged_out')->exists());
    }

    public function test_invalid_login_fails_validation_and_records_audit_log(): void
    {
        User::factory()->create(['email' => 'farmer@agronex.id']);

        $this->postJson('/api/v1/auth/login', [
            'email' => 'farmer@agronex.id',
            'password' => 'wrong-password',
        ])->assertUnprocessable();

        $this->assertDatabaseHas('audit_logs', ['action' => 'auth.login_failed']);
    }

    public function test_public_showcase_bypass_authenticates_only_dummy1_demo_account(): void
    {
        User::factory()->create(['email' => 'dummy1@agronex.id', 'name' => 'dummy1']);

        $res = $this->postJson('/api/v1/auth/showcase-bypass')
            ->assertOk()
            ->assertJsonPath('data.user.email', 'dummy1@agronex.id');

        $this->assertNotEmpty($res->json('data.token'));
    }
}
