<?php

namespace Tests\Feature\Api\V1;

use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class FieldDecisionAndPortableSamplingTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RolePermissionSeeder::class]);
    }

    public function test_portable_sampling_generates_25_points_and_computes_block_action_plan(): void
    {
        $reg = $this->postJson('/api/v1/auth/register', [
            'name' => 'Petani Portable',
            'email' => 'portable@agronex.id',
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
        ])->assertCreated();

        $token = $reg->json('data.token');
        $orgId = $reg->json('data.organization.id');

        $farmRes = $this->withToken($token)->postJson('/api/v1/farms', [
            'organization_id' => $orgId,
            'name' => 'Kebun Blok A Lembang',
            'location' => 'Lembang, Bandung Barat',
            'elevation' => 1250,
            'latitude' => -6.8116,
            'longitude' => 107.6177,
        ])->assertCreated();
        $farmId = $farmRes->json('data.id');

        $plotRes = $this->withToken($token)->postJson("/api/v1/farms/{$farmId}/plots", [
            'name' => 'Blok A Cabai',
            'area_size' => 1500,
            'geometry' => [
                'type' => 'polygon',
                'coordinates' => [
                    [-6.8112, 107.6172],
                    [-6.8112, 107.6182],
                    [-6.8120, 107.6182],
                    [-6.8120, 107.6172],
                ],
            ],
        ])->assertCreated();
        $plotId = $plotRes->json('data.id');

        // 1. Buat sesi Soil Portable 25 titik di Blok A
        $sessionRes = $this->withToken($token)->postJson('/api/v1/portable-sampling/sessions', [
            'farm_id' => $farmId,
            'plot_id' => $plotId,
            'sensor_domain' => 'soil',
            'sampling_pattern' => 'grid_25',
            'crop_name' => 'Cabai Merah',
            'plant_age_days' => 7,
        ])->assertCreated();

        $sessionId = $sessionRes->json('data.id');
        $points = $sessionRes->json('data.points');
        $this->assertCount(25, $points);
        $this->assertSame('T1', $points[0]['point_label']);
        $this->assertSame('T25', $points[24]['point_label']);
        $this->assertNotNull($points[0]['latitude']);
        $this->assertNotNull($points[0]['longitude']);

        // 2. Catat 1 titik (T1) secara langsung
        $point1Id = $points[0]['id'];
        $recordRes = $this->withToken($token)->postJson("/api/v1/portable-sampling/points/{$point1Id}", [
            'readings' => [
                'soil_moisture' => 56.5,
                'soil_ph' => 6.3,
                'soil_ec' => 1.4,
                'nitrogen' => 115,
                'phosphorus' => 45,
                'potassium' => 165,
            ],
            'notes' => 'Bedengan baris pertama bagus',
        ])->assertOk();

        $this->assertSame(1, $recordRes->json('data.recorded_points'));

        // 3. Catat batch titik termasuk titik bermasalah (T4 kering & asam)
        $batchRes = $this->withToken($token)->postJson("/api/v1/portable-sampling/sessions/{$sessionId}/batch", [
            'points' => [
                [
                    'point_number' => 2,
                    'readings' => ['soil_moisture' => 54.0, 'soil_ph' => 6.2, 'soil_ec' => 1.3],
                ],
                [
                    'point_number' => 3,
                    'readings' => ['soil_moisture' => 52.0, 'soil_ph' => 6.1, 'soil_ec' => 1.5],
                ],
                [
                    'point_number' => 4,
                    'readings' => ['soil_moisture' => 26.0, 'soil_ph' => 5.0, 'soil_ec' => 1.1],
                    'notes' => 'Selang drip tersumbat & tanah masam',
                ],
            ],
        ])->assertOk();

        $this->assertSame(4, $batchRes->json('data.recorded_points'));
        $this->assertContains('T4', $batchRes->json('data.summary_stats.anomaly_points'));
        $this->assertNotEmpty($batchRes->json('data.action_plan.steps'));
        $this->assertStringContainsString('T4', (string) $batchRes->json('data.action_plan.hotspot_note'));

        // 4. Buat sesi Water Portable (5 titik) & Lingkungan Portable (9 titik)
        $waterRes = $this->withToken($token)->postJson('/api/v1/portable-sampling/sessions', [
            'farm_id' => $farmId,
            'plot_id' => $plotId,
            'sensor_domain' => 'water',
            'sampling_pattern' => 'w_5',
        ])->assertCreated();
        $this->assertCount(5, $waterRes->json('data.points'));

        $this->withToken($token)->postJson("/api/v1/portable-sampling/sessions/{$waterRes->json('data.id')}/batch", [
            'points' => [
                ['point_number' => 1, 'readings' => ['water_ph' => 7.6, 'water_ec' => 1.8, 'dissolved_oxygen' => 6.8]],
                ['point_number' => 2, 'readings' => ['water_ph' => 7.5, 'water_ec' => 1.7, 'dissolved_oxygen' => 6.5]],
            ],
        ])->assertOk()
            ->assertJsonPath('data.recorded_points', 2);

        $envRes = $this->withToken($token)->postJson('/api/v1/portable-sampling/sessions', [
            'farm_id' => $farmId,
            'plot_id' => $plotId,
            'sensor_domain' => 'environment',
            'sampling_pattern' => 'grid_9',
        ])->assertCreated();
        $this->assertCount(9, $envRes->json('data.points'));

        $this->withToken($token)->postJson("/api/v1/portable-sampling/sessions/{$envRes->json('data.id')}/batch", [
            'points' => [
                ['point_number' => 1, 'readings' => ['air_temperature' => 25.5, 'air_humidity' => 86.0, 'light_intensity' => 31000]],
                ['point_number' => 2, 'readings' => ['air_temperature' => 26.0, 'air_humidity' => 88.0, 'light_intensity' => 29500]],
            ],
        ])->assertOk()
            ->assertJsonPath('data.recorded_points', 2);

        // 5. Jalankan Keputusan Cepat: Cabai Merah usia 1 minggu, populasi 1000 tanaman
        $quickRes = $this->withToken($token)->postJson('/api/v1/field-decision/quick', [
            'farm_id' => $farmId,
            'plot_id' => $plotId,
            'crop_name' => 'Cabai Merah',
            'age_value' => 1,
            'age_unit' => 'weeks',
            'plant_count' => 1000,
        ])->assertOk();

        $quickRes->assertJsonPath('data.ringkasan.tanaman', 'Cabai Merah')
            ->assertJsonPath('data.ringkasan.usia_hari', 7)
            ->assertJsonPath('data.ringkasan.usia_minggu', 1)
            ->assertJsonPath('data.ringkasan.populasi_tanaman', 1000);

        $this->assertNotEmpty($quickRes->json('data.keputusan_pupuk.jenis_pupuk'));
        $this->assertStringContainsString('gram / tanaman', (string) $quickRes->json('data.keputusan_pupuk.dosis_per_tanaman'));
        $this->assertStringContainsString('kg', (string) $quickRes->json('data.keputusan_pupuk.estimasi_total_kebun'));

        $this->assertNotEmpty($quickRes->json('data.keputusan_lahan.tindakan'));
        $this->assertContains('T4', $quickRes->json('data.keputusan_lahan.titik_perlu_perhatian'));
        $this->assertNotEmpty($quickRes->json('data.keputusan_air.tindakan'));
        $this->assertNotEmpty($quickRes->json('data.keputusan_lingkungan.tindakan'));
        $this->assertNotEmpty($quickRes->json('data.rekomendasi_organik'));
        $this->assertNotEmpty($quickRes->json('data.rekomendasi_regeneratif'));

        // Pastikan hasil survei portable (soil, water, environment) ikut terbaca di Keputusan Cepat
        $this->assertArrayHasKey('soil', $quickRes->json('data.ringkasan.sumber_data.portable_sessions'));
        $this->assertArrayHasKey('water', $quickRes->json('data.ringkasan.sumber_data.portable_sessions'));
        $this->assertArrayHasKey('environment', $quickRes->json('data.ringkasan.sumber_data.portable_sessions'));

        // Pastikan list sessions endpoint berfungsi dengan filter domain
        $this->withToken($token)->getJson("/api/v1/portable-sampling/sessions?farm_id={$farmId}&sensor_domain=soil")
            ->assertOk()
            ->assertJsonCount(1, 'data');
    }
}
