<?php

namespace Tests\Feature\Api\V1;

use App\Models\Farm;
use App\Models\FarmMember;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class FarmAndMultiTenancyTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolePermissionSeeder::class);
    }

    public function test_owner_can_manage_multiple_farms_plots_beds_and_activities(): void
    {
        $reg = $this->postJson('/api/v1/auth/register', [
            'name' => 'Owner One',
            'email' => 'owner1@agronex.id',
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
            'organization_name' => 'Agro Nusantara',
        ])->assertCreated();

        $token = $reg->json('data.token');
        $orgId = $reg->json('data.organization.id');

        $farmRes = $this->withToken($token)->postJson('/api/v1/farms', [
            'organization_id' => $orgId,
            'name' => 'Kebun Lembang',
            'location' => 'Bandung Barat',
            'area' => 3.5,
            'area_unit' => 'ha',
            'farming_mode' => 'regen',
        ])->assertCreated();

        $farmId = $farmRes->json('data.id');

        $plotRes = $this->withToken($token)->postJson("/api/v1/farms/{$farmId}/plots", [
            'name' => 'Blok A1',
            'area' => 1200,
            'area_unit' => 'm2',
            'soil_type' => 'Andosol',
        ])->assertCreated();

        $plotId = $plotRes->json('data.id');

        $this->withToken($token)->postJson("/api/v1/plots/{$plotId}/beds", [
            'name' => 'Bedengan 01',
            'area' => 40,
        ])->assertCreated();

        $this->withToken($token)->postJson("/api/v1/farms/{$farmId}/activities", [
            'plot_id' => $plotId,
            'activity_type' => 'composting',
            'activity_date' => now()->toDateString(),
            'description' => 'Spread 250kg mature compost before transplanting.',
            'quantity' => 250,
            'unit' => 'kg',
        ])->assertCreated();

        $this->withToken($token)->getJson("/api/v1/farms/{$farmId}/audit-logs")
            ->assertOk()
            ->assertJsonStructure(['data' => [['id', 'action', 'entity_type']]]);

        $this->withToken($token)->getJson('/api/v1/dashboard/summary')
            ->assertOk()
            ->assertJsonPath('data.metrics.farms_count', 1)
            ->assertJsonPath('data.metrics.plots_count', 1);
    }

    public function test_unauthorized_user_cannot_access_foreign_farm_or_plots(): void
    {
        $ownerReg = $this->postJson('/api/v1/auth/register', [
            'name' => 'Owner A',
            'email' => 'ownera@agronex.id',
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
        ])->assertCreated();

        $ownerToken = $ownerReg->json('data.token');
        $orgId = $ownerReg->json('data.organization.id');

        $farmId = $this->withToken($ownerToken)->postJson('/api/v1/farms', [
            'organization_id' => $orgId,
            'name' => 'Private Highland Farm',
        ])->assertCreated()->json('data.id');

        $intruder = User::factory()->create();
        Sanctum::actingAs($intruder);

        $this->getJson("/api/v1/farms/{$farmId}")->assertForbidden();
        $this->putJson("/api/v1/farms/{$farmId}", ['name' => 'Hijacked'])->assertForbidden();
        $this->deleteJson("/api/v1/farms/{$farmId}")->assertForbidden();
        $this->postJson("/api/v1/farms/{$farmId}/plots", ['name' => 'Illegal Plot'])->assertForbidden();
        $this->getJson("/api/v1/farms/{$farmId}/audit-logs")->assertForbidden();
        $this->getJson('/api/v1/farms')->assertOk()->assertJsonCount(0, 'data');
    }

    public function test_farm_viewer_can_read_but_cannot_mutate_farm_or_plots(): void
    {
        $ownerReg = $this->postJson('/api/v1/auth/register', [
            'name' => 'Owner B',
            'email' => 'ownerb@agronex.id',
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
        ])->assertCreated();

        $farmId = $this->withToken($ownerReg->json('data.token'))->postJson('/api/v1/farms', [
            'organization_id' => $ownerReg->json('data.organization.id'),
            'name' => 'Shared View Farm',
        ])->assertCreated()->json('data.id');

        $viewer = User::factory()->create();
        $viewerRole = Role::query()->where('slug', 'viewer')->firstOrFail();

        FarmMember::query()->create([
            'farm_id' => $farmId,
            'user_id' => $viewer->id,
            'role_id' => $viewerRole->id,
            'status' => 'active',
        ]);

        Sanctum::actingAs($viewer);

        $this->getJson("/api/v1/farms/{$farmId}")->assertOk();
        $this->putJson("/api/v1/farms/{$farmId}", ['name' => 'Renamed'])->assertForbidden();
        $this->postJson("/api/v1/farms/{$farmId}/plots", ['name' => 'Blocked Plot'])->assertForbidden();
        $this->assertNotNull(Farm::query()->find($farmId));
    }
}
