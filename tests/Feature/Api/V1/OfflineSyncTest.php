<?php

namespace Tests\Feature\Api\V1;

use App\Models\Crop;
use App\Models\CropObservation;
use App\Models\FarmActivity;
use Database\Seeders\CropCatalogSeeder;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class OfflineSyncTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RolePermissionSeeder::class, CropCatalogSeeder::class]);
    }

    public function test_offline_batch_sync_is_idempotent_and_blocks_unsafe_actuator_commands(): void
    {
        $reg = $this->postJson('/api/v1/auth/register', [
            'name' => 'Field Operator',
            'email' => 'field@agronex.id',
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
        ])->assertCreated();

        $token = $reg->json('data.token');
        $orgId = $reg->json('data.organization.id');

        $farmId = $this->withToken($token)->postJson('/api/v1/farms', [
            'organization_id' => $orgId,
            'name' => 'Kebun Offline Test',
        ])->json('data.id');

        $plotId = $this->withToken($token)->postJson("/api/v1/farms/{$farmId}/plots", [
            'name' => 'Blok Timur',
        ])->json('data.id');

        $crop = Crop::query()->firstOrFail();
        $cycleId = $this->withToken($token)->postJson('/api/v1/crop-cycles', [
            'farm_id' => $farmId,
            'plot_id' => $plotId,
            'crop_id' => $crop->id,
            'planting_date' => now()->subDays(7)->toDateString(),
        ])->json('data.id');

        $batchPayload = [
            'items' => [
                [
                    'client_uuid' => 'off-act-001',
                    'entity_type' => 'farm_activity',
                    'farm_id' => $farmId,
                    'created_at' => now()->subMinutes(15)->toIso8601String(),
                    'payload' => [
                        'plot_id' => $plotId,
                        'activity_type' => 'mulching',
                        'activity_date' => now()->toDateString(),
                        'description' => 'Applied rice straw mulch offline.',
                    ],
                ],
                [
                    'client_uuid' => 'off-obs-001',
                    'entity_type' => 'crop_observation',
                    'farm_id' => $farmId,
                    'created_at' => now()->subMinutes(10)->toIso8601String(),
                    'payload' => [
                        'crop_cycle_id' => $cycleId,
                        'observation_date' => now()->toDateString(),
                        'observed_stage' => 'early_vegetative',
                        'plant_condition' => 'healthy',
                        'notes' => 'Captured without internet signal.',
                    ],
                ],
                [
                    'client_uuid' => 'off-cmd-999',
                    'entity_type' => 'device_command',
                    'farm_id' => $farmId,
                    'created_at' => now()->subMinutes(5)->toIso8601String(),
                    'payload' => [
                        'command' => 'OPEN_VALVE',
                        'duration_seconds' => 600,
                    ],
                ],
            ],
        ];

        $firstSync = $this->withToken($token)->postJson('/api/v1/sync/batch', $batchPayload)->assertOk();

        $firstSync->assertJsonPath('data.results.0.status', 'synced');
        $firstSync->assertJsonPath('data.results.1.status', 'synced');
        $firstSync->assertJsonPath('data.results.2.status', 'rejected');

        $this->assertSame(1, FarmActivity::query()->where('client_uuid', 'off-act-001')->count());
        $this->assertSame(1, CropObservation::query()->where('client_uuid', 'off-obs-001')->count());
        $this->assertSame(7, CropObservation::query()->where('client_uuid', 'off-obs-001')->firstOrFail()->plant_age_days);

        // Resubmit identical batch to verify strict idempotency
        $secondSync = $this->withToken($token)->postJson('/api/v1/sync/batch', $batchPayload)->assertOk();
        $secondSync->assertJsonPath('data.results.0.status', 'duplicate');
        $secondSync->assertJsonPath('data.results.1.status', 'duplicate');
        $secondSync->assertJsonPath('data.results.2.status', 'rejected');

        $this->assertSame(1, FarmActivity::query()->where('client_uuid', 'off-act-001')->count());
        $this->assertSame(1, CropObservation::query()->where('client_uuid', 'off-obs-001')->count());
    }
}
