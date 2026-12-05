<?php

namespace Database\Seeders;

use App\Models\DeviceType;
use App\Models\SensorParameter;
use Illuminate\Database\Seeder;

class IoTCatalogSeeder extends Seeder
{
    public function run(): void
    {
        $deviceTypes = [
            ['code' => 'SOILSENSE', 'name' => 'SoilSense Probe (ESP32)', 'category' => 'sensor', 'description' => 'Sensor kelembapan tanah, suhu tanah, pH tanah, EC, dan NPK.'],
            ['code' => 'WATERSENSE', 'name' => 'WaterSense Monitor', 'category' => 'sensor', 'description' => 'Sensor kualitas air irigasi/fertigasi (pH air, EC/TDS, oksigen terlarut).'],
            ['code' => 'ENVIROSENSE', 'name' => 'EnviroSense Weather Node', 'category' => 'sensor', 'description' => 'Stasiun cuaca mikro (suhu udara, kelembapan relatif, intensitas cahaya, curah hujan).'],
            ['code' => 'DRIP_IRRIGATION', 'name' => 'Smart Drip Valve Controller', 'category' => 'actuator', 'description' => 'Pengendali katup solenoid irigasi tetes dengan batas durasi pengaman.'],
            ['code' => 'FERTIGATION_MIXER', 'name' => 'Smart Fertigation Mixer', 'category' => 'actuator', 'description' => 'Unit pencampur pupuk cair otomatis berbasis target EC & pH (AB Mix / nutrisi organik cair).'],
            ['code' => 'SMART_PUMP', 'name' => 'Smart Pump Relay', 'category' => 'actuator', 'description' => 'Kontrol pompa air pintar dengan sensor aliran & proteksi kering.'],
            ['code' => 'EDGE_CONTROLLER', 'name' => 'TERRA Edge Controller', 'category' => 'controller', 'description' => 'Gateway lokal-first penyimpan data sementara & pengaman irigasi lokal tanpa internet.'],
        ];

        foreach ($deviceTypes as $type) {
            DeviceType::query()->firstOrCreate(['code' => $type['code']], $type);
        }

        $parameters = [
            ['code' => 'soil_moisture', 'name' => 'Kelembapan Tanah', 'unit' => '%', 'min_normal' => 35, 'max_normal' => 75, 'description' => 'Kadar air volumetrik tanah.'],
            ['code' => 'soil_temperature', 'name' => 'Suhu Tanah', 'unit' => '°C', 'min_normal' => 18, 'max_normal' => 30, 'description' => 'Suhu zona perakaran tanaman.'],
            ['code' => 'soil_ph', 'name' => 'pH Tanah', 'unit' => 'pH', 'min_normal' => 5.8, 'max_normal' => 7.0, 'description' => 'Tingkat kemasaman tanah.'],
            ['code' => 'soil_ec', 'name' => 'EC Tanah', 'unit' => 'mS/cm', 'min_normal' => 0.8, 'max_normal' => 2.5, 'description' => 'Daya hantar listrik / kadar garam terlarut tanah.'],
            ['code' => 'nitrogen', 'name' => 'Nitrogen (N)', 'unit' => 'mg/kg', 'min_normal' => 20, 'max_normal' => 120, 'description' => 'Ketersediaan unsur hara Nitrogen.'],
            ['code' => 'phosphorus', 'name' => 'Fosfor (P)', 'unit' => 'mg/kg', 'min_normal' => 15, 'max_normal' => 80, 'description' => 'Ketersediaan unsur hara Fosfor.'],
            ['code' => 'potassium', 'name' => 'Kalium (K)', 'unit' => 'mg/kg', 'min_normal' => 60, 'max_normal' => 250, 'description' => 'Ketersediaan unsur hara Kalium.'],
            ['code' => 'water_ph', 'name' => 'pH Air / Larutan', 'unit' => 'pH', 'min_normal' => 5.5, 'max_normal' => 6.8, 'description' => 'pH air irigasi atau larutan nutrisi fertigasi.'],
            ['code' => 'water_ec', 'name' => 'EC Larutan Nutrisi', 'unit' => 'mS/cm', 'min_normal' => 0.5, 'max_normal' => 2.8, 'description' => 'Kepekatan larutan pupuk fertigasi.'],
            ['code' => 'water_tds', 'name' => 'TDS Air / Nutrisi', 'unit' => 'ppm', 'min_normal' => 150, 'max_normal' => 1400, 'description' => 'Total padatan terlarut (Total Dissolved Solids) pada air irigasi/nutrisi.'],
            ['code' => 'water_temperature', 'name' => 'Suhu Air', 'unit' => '°C', 'min_normal' => 16, 'max_normal' => 28, 'description' => 'Suhu air baku atau tandon larutan nutrisi.'],
            ['code' => 'water_turbidity', 'name' => 'Kekeruhan Air (Turbidity)', 'unit' => 'NTU', 'min_normal' => 0, 'max_normal' => 25, 'description' => 'Tingkat kejernihan atau kekeruhan air irigasi.'],
            ['code' => 'water_level', 'name' => 'Ketinggian Air Tangki', 'unit' => '%', 'min_normal' => 20, 'max_normal' => 100, 'description' => 'Persentase volume air pada tandon/bak penampung.'],
            ['code' => 'dissolved_oxygen', 'name' => 'Oksigen Terlarut (DO)', 'unit' => 'mg/L', 'min_normal' => 5.0, 'max_normal' => 10.0, 'description' => 'Kadar oksigen terlarut pada tangki air/nutrisi.'],
            ['code' => 'air_temperature', 'name' => 'Suhu Udara', 'unit' => '°C', 'min_normal' => 18, 'max_normal' => 33, 'description' => 'Suhu lingkungan kanopi tanaman.'],
            ['code' => 'air_humidity', 'name' => 'Kelembapan Udara', 'unit' => '%', 'min_normal' => 50, 'max_normal' => 85, 'description' => 'Kelembapan relatif (RH) udara lahan.'],
            ['code' => 'air_pressure', 'name' => 'Tekanan Udara', 'unit' => 'hPa', 'min_normal' => 980, 'max_normal' => 1030, 'description' => 'Tekanan atmosfer barometrik di lokasi kebun.'],
            ['code' => 'light_intensity', 'name' => 'Intensitas Cahaya', 'unit' => 'lux', 'min_normal' => 5000, 'max_normal' => 85000, 'description' => 'Intensitas radiasi cahaya di lahan/greenhouse.'],
            ['code' => 'wind_speed', 'name' => 'Kecepatan Angin', 'unit' => 'm/s', 'min_normal' => 0, 'max_normal' => 15, 'description' => 'Kecepatan tiupan angin di area kebun.'],
            ['code' => 'rainfall', 'name' => 'Curah Hujan', 'unit' => 'mm', 'min_normal' => 0, 'max_normal' => 50, 'description' => 'Akumulasi curah hujan lokal.'],
        ];

        foreach ($parameters as $param) {
            SensorParameter::query()->firstOrCreate(['code' => $param['code']], $param);
        }
    }
}
