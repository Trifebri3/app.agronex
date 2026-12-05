<?php

namespace Tests\Feature\Api\V1;

use App\Models\DeviceType;
use Database\Seeders\IoTCatalogSeeder;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class IoTAndAutomationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RolePermissionSeeder::class, IoTCatalogSeeder::class]);
    }

    public function test_iot_device_registration_telemetry_ingestion_and_replay_protection(): void
    {
        $reg = $this->postJson('/api/v1/auth/register', [
            'name' => 'Teknisi IoT',
            'email' => 'iot@agronex.id',
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
        ])->assertCreated();

        $token = $reg->json('data.token');
        $orgId = $reg->json('data.organization.id');

        $farmId = $this->withToken($token)->postJson('/api/v1/farms', [
            'organization_id' => $orgId,
            'name' => 'Greenhouse Lembang',
        ])->assertCreated()->json('data.id');

        $deviceType = DeviceType::query()->where('code', 'SOILSENSE')->firstOrFail();

        $deviceRes = $this->withToken($token)->postJson('/api/v1/devices', [
            'farm_id' => $farmId,
            'device_type_id' => $deviceType->id,
            'device_code' => 'TERRA-NODE-01',
            'device_name' => 'Node Tanah Blok A',
            'connectivity_type' => 'wifi_mqtt',
        ])->assertCreated();

        $deviceId = $deviceRes->json('data.device.id');
        $deviceToken = $deviceRes->json('data.device_token');
        $this->assertStringStartsWith('trx_dev_', $deviceToken);

        // Unauthorized telemetry request is rejected
        $this->postJson('/api/v1/iot/v1/telemetry', [
            'readings' => ['soil_moisture' => 42.5],
        ])->assertUnauthorized();

        $this->withHeader('X-Device-Token', 'invalid_token')
            ->postJson('/api/v1/iot/v1/telemetry', [
                'readings' => ['soil_moisture' => 42.5],
            ])->assertUnauthorized();

        // Valid device telemetry ingestion
        $ingestRes = $this->withHeader('X-Device-Token', $deviceToken)
            ->postJson('/api/v1/iot/v1/telemetry', [
                'event_id' => 'evt-2026-0001',
                'readings' => [
                    'soil_moisture' => 41.2,
                    'soil_temperature' => 25.4,
                    'soil_ph' => 6.3,
                ],
                'battery_level' => 88.5,
                'signal_strength' => -64,
                'uptime_seconds' => 3600,
            ])->assertCreated();

        $this->assertSame('processed', $ingestRes->json('data.status'));
        $this->assertSame(3, $ingestRes->json('data.measurements_saved'));
        $this->assertDatabaseCount('device_raw_payloads', 1);
        $this->assertDatabaseCount('sensor_measurements', 3);
        $this->assertDatabaseCount('device_health_logs', 1);
        $this->assertDatabaseHas('devices', [
            'id' => $deviceId,
            'status' => 'online',
        ]);

        // Replay protection ignores duplicate event_id
        $this->withHeader('X-Device-Token', $deviceToken)
            ->postJson('/api/v1/iot/v1/telemetry', [
                'event_id' => 'evt-2026-0001',
                'readings' => ['soil_moisture' => 41.2],
            ])->assertOk()
            ->assertJsonPath('data.status', 'duplicate');

        $this->assertDatabaseCount('sensor_measurements', 3);

        // Farm measurements endpoint returns latest readings & time series
        $this->withToken($token)
            ->getJson("/api/v1/farms/{$farmId}/measurements")
            ->assertOk()
            ->assertJsonCount(3, 'data.latest');

        // Rotate credential revokes old token
        $rotated = $this->withToken($token)
            ->postJson("/api/v1/devices/{$deviceId}/credentials/rotate")
            ->assertOk()
            ->json('data.device_token');

        $this->assertNotSame($deviceToken, $rotated);
        $this->withHeader('X-Device-Token', $deviceToken)
            ->postJson('/api/v1/iot/v1/telemetry', [
                'readings' => ['soil_moisture' => 40.0],
            ])->assertUnauthorized();
    }

    public function test_smart_irrigation_and_fertigation_automation_with_failsafe_and_emergency_stop(): void
    {
        $reg = $this->postJson('/api/v1/auth/register', [
            'name' => 'Manajer Irigasi',
            'email' => 'irigasi@agronex.id',
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
        ])->assertCreated();

        $token = $reg->json('data.token');
        $orgId = $reg->json('data.organization.id');

        $farmId = $this->withToken($token)->postJson('/api/v1/farms', [
            'organization_id' => $orgId,
            'name' => 'Kebun Melon Hidroponik',
        ])->assertCreated()->json('data.id');

        $controllerType = DeviceType::query()->where('code', 'FERTIGATION_MIXER')->firstOrFail();
        $controllerId = $this->withToken($token)->postJson('/api/v1/devices', [
            'farm_id' => $farmId,
            'device_type_id' => $controllerType->id,
            'device_code' => 'FERTI-MIX-01',
            'device_name' => 'Mixer Fertigasi AB-Mix',
        ])->assertCreated()->json('data.device.id');

        $systemRes = $this->withToken($token)->postJson('/api/v1/automation/systems', [
            'farm_id' => $farmId,
            'device_id' => $controllerId,
            'name' => 'Sistem Fertigasi Greenhouse 1',
            'irrigation_type' => 'fertigation_mixer',
            'max_duration_seconds' => 600,
            'default_zone_name' => 'Zona Melon A',
        ])->assertCreated();

        $zoneId = $systemRes->json('data.zones.0.id');
        $this->assertNotNull($zoneId);

        // Fail-safe rejects schedule exceeding max_duration_seconds (600s)
        $this->withToken($token)->postJson("/api/v1/automation/zones/{$zoneId}/schedules", [
            'name' => 'Fertigasi Berlebih',
            'schedule_type' => 'fertigation_mix',
            'duration_seconds' => 900,
        ])->assertUnprocessable()->assertJsonValidationErrors(['duration_seconds']);

        // Valid schedule succeeds
        $scheduleId = $this->withToken($token)->postJson("/api/v1/automation/zones/{$zoneId}/schedules", [
            'name' => 'Fertigasi Pagi AB-Mix',
            'schedule_type' => 'fertigation_mix',
            'start_time' => '06:30',
            'duration_seconds' => 300,
            'fertigation_recipe' => [
                'target_ec' => 1.8,
                'target_ph' => 6.0,
                'stock_a_ml' => 50,
                'stock_b_ml' => 50,
            ],
        ])->assertCreated()->json('data.id');

        // Toggle schedule off
        $this->withToken($token)
            ->putJson("/api/v1/automation/schedules/{$scheduleId}/toggle")
            ->assertOk()
            ->assertJsonPath('data.enabled', false);

        // Manual fertigation trigger creates IrrigationEvent & DeviceCommand
        $this->withToken($token)->postJson("/api/v1/automation/zones/{$zoneId}/trigger", [
            'action_mode' => 'fertigation',
            'duration_seconds' => 180,
            'fertigation_details' => ['target_ec' => 1.9, 'stock_a_ml' => 40, 'stock_b_ml' => 40],
        ])->assertCreated()
            ->assertJsonPath('data.action_mode', 'fertigation')
            ->assertJsonPath('data.triggered_by', 'manual');

        $this->assertDatabaseHas('irrigation_zones', [
            'id' => $zoneId,
            'status' => 'fertigating',
        ]);
        $this->assertDatabaseCount('device_commands', 1);

        // Emergency stop returns zone to idle and logs stop command
        $this->withToken($token)
            ->postJson("/api/v1/automation/zones/{$zoneId}/stop")
            ->assertOk();

        $this->assertDatabaseHas('irrigation_zones', [
            'id' => $zoneId,
            'status' => 'idle',
        ]);
        $this->assertDatabaseCount('device_commands', 2);
    }
}
