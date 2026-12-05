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
}
