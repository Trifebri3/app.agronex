<?php

namespace Tests\Feature\Api\V1;

use App\Models\Device;
use Database\Seeders\Dummy1ShowcaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class WaterSensor00101ApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([Dummy1ShowcaseSeeder::class]);
    }

    public function test_water_sensor_00101_is_connected_to_dummy1_and_processes_live_data(): void
    {
        $device = Device::query()->where('device_code', '00101')->first();
        $this->assertNotNull($device);
        $this->assertSame('Sensor Air 00101 (WaterSense Live)', $device->device_name);

        // 1. Token salah ditolak (401)
        $this->postJson('/api/v1/iot/devices/00101/ingest', [
            'ph' => 6.4,
        ], ['X-Device-Token' => 'token_salah'])->assertUnauthorized();

        // 2. Kirim data flat ala ESP32 / Arduino ke Sensor Air kode 00101
        $ingest = $this->postJson('/api/v1/iot/devices/00101/ingest', [
            'ph' => 7.7,
            'ec' => 2.1,
            'tds' => 1050,
            'do' => 6.4,
            'suhu' => 24.5,
            'turbidity' => 6.0,
            'level' => 85,
            'battery' => 98,
            'rssi' => -52,
        ], ['X-Device-Token' => 'agronex_water_00101_dummy1'])->assertCreated();

        $ingest->assertJsonPath('data.device.device_code', '00101')
            ->assertJsonPath('data.ingestion.measurements_saved', 7)
            ->assertJsonPath('data.water_analysis.status', 'Perlu Penyesuaian');

        $this->assertStringContainsString('basa', (string) $ingest->json('data.water_analysis.warnings.0'));

        // 3. Cek endpoint GET latest untuk perangkat 00101
        $latest = $this->getJson('/api/v1/iot/devices/00101/latest', [
            'X-Device-Token' => 'agronex_water_00101_dummy1',
        ])->assertOk();

        $latest->assertJsonPath('data.device.device_code', '00101')
            ->assertJsonPath('data.water_analysis.status', 'Perlu Penyesuaian');

        // 4. Login sebagai akun dummy1@agronex.id & pastikan data live 00101 langsung masuk ke Keputusan Cepat
        $login = $this->postJson('/api/v1/auth/login', [
            'email' => 'dummy1@agronex.id',
            'password' => '1',
        ])->assertOk();

        $userToken = $login->json('data.token');

        $quick = $this->withToken($userToken)->postJson('/api/v1/field-decision/quick', [
            'farm_id' => $device->farm_id,
            'plot_id' => $device->plot_id,
            'crop_name' => 'Cabai Merah',
            'age_value' => 1,
            'age_unit' => 'weeks',
            'plant_count' => 2400,
        ])->assertOk();

        $this->assertEquals(7.7, $quick->json('data.keputusan_air.ph_air'));
        $this->assertNotEmpty($quick->json('data.keputusan_air.warnings'));
    }

    public function test_exact_watersense_esp32_firmware_json_payload_is_normalized_and_stored(): void
    {
        $res = $this->postJson('/api/v1/iot/devices/00101/ingest', [
            'device_id' => '00101',
            'temperature_c' => 26.8,
            'ph' => null,
            'turbidity_voltage' => 0.013,
            'turbidity_raw' => 16,
            'tds_ppm' => 640.5,
            'ph_raw' => 138,
            'tds_raw' => 845,
            'ph_demo_estimate' => 7.45,
            'turbidity_demo_index' => 12.5,
            'decision_priority' => 'HIGH',
            'decision_title' => 'INSPECT WATER / FILTRATION',
            'decision_explanation' => 'Indeks turbidity demo melewati ambang simulasi.',
            'decision_actions' => 'Periksa sampel air dan unit filtrasi.',
            'demo_mode' => true,
        ], ['X-Device-Token' => 'agronex_water_00101_dummy1'])->assertCreated();

        // 5 normalized measurements saved: water_temperature, water_ph (from ph_demo_estimate), water_tds, water_ec (auto from tds_ppm/500), water_turbidity
        $res->assertJsonPath('data.ingestion.measurements_saved', 5)
            ->assertJsonPath('data.normalized_readings.water_temperature', 26.8)
            ->assertJsonPath('data.normalized_readings.water_ph', 7.45)
            ->assertJsonPath('data.normalized_readings.water_tds', 640.5)
            ->assertJsonPath('data.normalized_readings.water_ec', 1.28)
            ->assertJsonPath('data.normalized_readings.water_turbidity', 12.5)
            ->assertJsonPath('data.edge_decision.decision_title', 'INSPECT WATER / FILTRATION');

        $this->getJson('/api/v1/iot/devices/00101/latest', [
            'X-Device-Token' => 'agronex_water_00101_dummy1',
        ])->assertOk()
            ->assertJsonPath('data.edge_decision.decision_priority', 'HIGH');

        // Verifikasi endpoint records (Rekaman Terolah + Data Mentah JSON) dan ekspor Excel (.xls) & CSV
        $device = Device::query()->where('device_code', '00101')->firstOrFail();
        $login = $this->postJson('/api/v1/auth/login', [
            'email' => 'dummy1@agronex.id',
            'password' => '1',
        ])->assertOk();
        $userToken = $login->json('data.token');

        $records = $this->withToken($userToken)
            ->getJson("/api/v1/devices/{$device->id}/records")
            ->assertOk();

        $records->assertJsonPath('data.device.device_code', '00101')
            ->assertJsonPath('data.summary.total_measurements', 5)
            ->assertJsonPath('data.summary.total_raw_payloads', 1);

        $xlsRes = $this->withToken($userToken)
            ->get("/api/v1/devices/{$device->id}/export?format=xls")
            ->assertOk();
        $this->assertStringContainsString('application/vnd.ms-excel', (string) $xlsRes->headers->get('Content-Type'));
        $this->assertStringContainsString('INSPECT WATER / FILTRATION', $xlsRes->getContent());

        $csvRes = $this->withToken($userToken)
            ->get("/api/v1/devices/{$device->id}/export?format=csv&dataset=measurements")
            ->assertOk();
        $this->assertStringContainsString('text/csv', (string) $csvRes->headers->get('Content-Type'));
        $this->assertStringContainsString('water_tds', $csvRes->getContent());
    }

    public function test_envirosense_agronex_env_001_firmware_payload_is_normalized_and_synced_to_dummy1(): void
    {
        $device = Device::query()->where('device_code', 'AGRONEX-ENV-001')->first();
        $this->assertNotNull($device);

        $res = $this->postJson('/api/v1/iot/devices/AGRONEX-ENV-001/ingest', [
            'device_id' => 'AGRONEX-ENV-001',
            'mode' => 'OUTDOOR',
            'data_source' => 'SIMULATED',
            'suhu' => 34.2,
            'kelembapan' => 86.5,
            'tekanan' => 1008.4,
            'cahaya' => 48500.0,
            'kecepatan_angin' => 11.4,
            'curah_hujan' => 5.2,
            'status_hujan' => 'RAIN',
            'simulation' => true,
        ], ['X-Device-Token' => 'agronex_env_001_dummy1'])->assertCreated();

        $res->assertJsonPath('data.device.device_code', 'AGRONEX-ENV-001')
            ->assertJsonPath('data.ingestion.measurements_saved', 6)
            ->assertJsonPath('data.normalized_readings.air_temperature', 34.2)
            ->assertJsonPath('data.normalized_readings.air_humidity', 86.5)
            ->assertJsonPath('data.normalized_readings.air_pressure', 1008.4)
            ->assertJsonPath('data.normalized_readings.light_intensity', 48500)
            ->assertJsonPath('data.normalized_readings.wind_speed', 11.4)
            ->assertJsonPath('data.normalized_readings.rainfall', 5.2)
            ->assertJsonPath('data.environment_analysis.status', 'Segera Tangani')
            ->assertJsonPath('data.edge_decision.status_hujan', 'RAIN');

        // Verifikasi langsung masuk ke Keputusan Cepat akun dummy1@agronex.id
        $login = $this->postJson('/api/v1/auth/login', [
            'email' => 'dummy1@agronex.id',
            'password' => '1',
        ])->assertOk();
        $userToken = $login->json('data.token');

        $quick = $this->withToken($userToken)->postJson('/api/v1/field-decision/quick', [
            'farm_id' => $device->farm_id,
            'plot_id' => $device->plot_id,
            'crop_name' => 'Cabai Merah',
            'age_value' => 1,
            'age_unit' => 'weeks',
            'plant_count' => 2400,
        ])->assertOk();

        $this->assertEquals(34.2, $quick->json('data.keputusan_lingkungan.suhu_udara'));
        $this->assertEquals(86.5, $quick->json('data.keputusan_lingkungan.kelembapan_udara'));
    }
}
