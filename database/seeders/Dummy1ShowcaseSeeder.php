<?php

namespace Database\Seeders;

use App\Enums\ActivityType;
use App\Enums\CropCycleStatus;
use App\Enums\FarmingMode;
use App\Enums\GrowthStage;
use App\Enums\OrganizationType;
use App\Enums\PlantCondition;
use App\Enums\PlotStatus;
use App\Models\Bed;
use App\Models\Crop;
use App\Models\CropCycle;
use App\Models\CropObservation;
use App\Models\Device;
use App\Models\DeviceCredential;
use App\Models\DeviceHealthLog;
use App\Models\DeviceType;
use App\Models\Farm;
use App\Models\FarmActivity;
use App\Models\FarmMember;
use App\Models\FarmTransaction;
use App\Models\IrrigationEvent;
use App\Models\IrrigationSchedule;
use App\Models\IrrigationSystem;
use App\Models\IrrigationZone;
use App\Models\NotificationPreference;
use App\Models\Organization;
use App\Models\OrganizationUser;
use App\Models\Plot;
use App\Models\PortableSamplingSession;
use App\Models\Recommendation;
use App\Models\RecommendationAction;
use App\Models\RecommendationEvidence;
use App\Models\RecommendationFeedback;
use App\Models\Role;
use App\Models\SensorMeasurement;
use App\Models\SensorParameter;
use App\Models\User;
use App\Services\Decision\PortableSamplingService;
use Illuminate\Database\Seeder;
use Illuminate\Http\Request;

class Dummy1ShowcaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call([
            RolePermissionSeeder::class,
            CropCatalogSeeder::class,
            IoTCatalogSeeder::class,
            KnowledgeAndAiSeeder::class,
        ]);

        $orgOwnerRole = Role::query()->where('slug', 'org_owner')->firstOrFail();
        $farmOwnerRole = Role::query()->where('slug', 'farm_manager')->firstOrFail();

        // 1. Akun dummy1 (password mudah: 1)
        $user = User::query()->updateOrCreate(
            ['email' => 'dummy1@agronex.id'],
            [
                'name' => 'dummy1',
                'password' => '1',
                'phone' => '+6281234567891',
                'preferred_language' => 'id',
                'email_verified_at' => now(),
            ],
        );

        // 2. Organisasi Koperasi Tani
        $org = Organization::query()->updateOrCreate(
            ['name' => 'Koperasi Tani Maju Lembang (dummy1)'],
            [
                'organization_type' => OrganizationType::Cooperative,
                'description' => 'Ruang kerja showcase lengkap Platform TERRA (Peta Polygon GIS, IoT Sensor, Otomasi Fertigasi, Keuangan & Analisa Biaya, serta ACRE AI).',
                'address' => 'Jl. Maribaya KM 4, Lembang, Bandung Barat, Jawa Barat',
                'status' => 'active',
            ],
        );

        OrganizationUser::query()->updateOrCreate(
            ['organization_id' => $org->id, 'user_id' => $user->id],
            ['role_id' => $orgOwnerRole->id, 'status' => 'active'],
        );

        NotificationPreference::query()->updateOrCreate(
            ['user_id' => $user->id],
            [
                'email_enabled' => true,
                'whatsapp_enabled' => true,
                'whatsapp_number' => '6285862319524',
                'daily_report_enabled' => true,
                'daily_report_time' => '07:00',
                'alert_sensor_enabled' => true,
                'alert_automation_enabled' => true,
                'alert_mentoring_enabled' => true,
                'whatsapp_chatbot_enabled' => true,
            ],
        );

        // 3. Lahan 1: Kebun Agro Lembang Utama (dengan Batas Polygon GIS Satelit Nyata)
        $farm1 = Farm::query()->updateOrCreate(
            ['organization_id' => $org->id, 'name' => 'Kebun Agro Lembang Utama'],
            [
                'owner_id' => $user->id,
                'location' => 'Lembang, Bandung Barat, Jawa Barat',
                'latitude' => -6.81165,
                'longitude' => 107.61775,
                'area' => 1.85,
                'area_unit' => 'ha',
                'elevation' => 1250,
                'farming_mode' => FarmingMode::Hybrid,
                'timezone' => 'Asia/Jakarta',
                'description' => 'Kebun hortikultura terpadu presisi & regeneratif dengan irigasi tetes, fertigasi AB-Mix, dan pemantauan sensor tanah real-time.',
                'geometry' => [
                    'type' => 'Polygon',
                    'color' => '#10b981',
                    'area_m2' => 18540,
                    'perimeter_m' => 554,
                    'coordinates' => [
                        [-6.81095, 107.61695],
                        [-6.81095, 107.61855],
                        [-6.81235, 107.61855],
                        [-6.81242, 107.61745],
                        [-6.81185, 107.61692],
                    ],
                ],
            ],
        );

        FarmMember::query()->updateOrCreate(
            ['farm_id' => $farm1->id, 'user_id' => $user->id],
            ['role_id' => $farmOwnerRole->id, 'joined_at' => now()->subDays(60), 'status' => 'active'],
        );

        // 4. Lahan 2: Kebun Regeneratif Ciwidey
        $farm2 = Farm::query()->updateOrCreate(
            ['organization_id' => $org->id, 'name' => 'Kebun Regeneratif Ciwidey'],
            [
                'owner_id' => $user->id,
                'location' => 'Ciwidey, Kabupaten Bandung, Jawa Barat',
                'latitude' => -7.0933,
                'longitude' => 107.4494,
                'area' => 1.15,
                'area_unit' => 'ha',
                'elevation' => 1410,
                'farming_mode' => FarmingMode::Regen,
                'timezone' => 'Asia/Jakarta',
                'description' => 'Lahan budidaya regeneratif berbasis kompos, mulsa jerami, dan pengendalian hayati.',
                'geometry' => [
                    'type' => 'Polygon',
                    'color' => '#14b8a6',
                    'area_m2' => 11520,
                    'perimeter_m' => 432,
                    'coordinates' => [
                        [-7.0928, 107.4488],
                        [-7.0928, 107.4500],
                        [-7.0938, 107.4500],
                        [-7.0938, 107.4488],
                    ],
                ],
            ],
        );

        FarmMember::query()->updateOrCreate(
            ['farm_id' => $farm2->id, 'user_id' => $user->id],
            ['role_id' => $farmOwnerRole->id, 'joined_at' => now()->subDays(45), 'status' => 'active'],
        );

        // 5. Plot & Zona Polygon Berwarna di Lahan 1 + Bedengan
        $plotA = Plot::query()->updateOrCreate(
            ['farm_id' => $farm1->id, 'name' => 'Blok A · Cabai Merah Keriting'],
            [
                'area' => 6200,
                'area_unit' => 'm2',
                'soil_type' => 'Andosol Subur',
                'soil_description' => 'pH 6.3, drainase sangat baik, dilapisi mulsa perak-hitam.',
                'status' => PlotStatus::Active,
                'geometry' => [
                    'type' => 'Polygon',
                    'color' => '#10b981',
                    'area_m2' => 6210,
                    'perimeter_m' => 318,
                    'coordinates' => [
                        [-6.81105, 107.61705],
                        [-6.81105, 107.61782],
                        [-6.81170, 107.61782],
                        [-6.81170, 107.61705],
                    ],
                ],
            ],
        );

        $plotB = Plot::query()->updateOrCreate(
            ['farm_id' => $farm1->id, 'name' => 'Blok B · Tomat Greenhouse'],
            [
                'area' => 4850,
                'area_unit' => 'm2',
                'soil_type' => 'Cocopeat + Sekam Bakar',
                'soil_description' => 'Greenhouse UV 200 mikron dengan sistem fertigasi tetes AB-Mix.',
                'status' => PlotStatus::Active,
                'geometry' => [
                    'type' => 'Polygon',
                    'color' => '#0ea5e9',
                    'area_m2' => 4850,
                    'perimeter_m' => 282,
                    'coordinates' => [
                        [-6.81105, 107.61790],
                        [-6.81105, 107.61848],
                        [-6.81170, 107.61848],
                        [-6.81170, 107.61790],
                    ],
                ],
            ],
        );

        $plotC = Plot::query()->updateOrCreate(
            ['farm_id' => $farm1->id, 'name' => 'Blok C · Melon & Organik'],
            [
                'area' => 5400,
                'area_unit' => 'm2',
                'soil_type' => 'Andosol Humus Organik',
                'soil_description' => 'Zona rotasi regeneratif dengan aplikasi kompos kotoran sapi matang & Trichoderma.',
                'status' => PlotStatus::Active,
                'geometry' => [
                    'type' => 'Polygon',
                    'color' => '#f59e0b',
                    'area_m2' => 5410,
                    'perimeter_m' => 306,
                    'coordinates' => [
                        [-6.81178, 107.61708],
                        [-6.81178, 107.61845],
                        [-6.81228, 107.61845],
                        [-6.81232, 107.61745],
                    ],
                ],
            ],
        );

        $plotCiwidey = Plot::query()->updateOrCreate(
            ['farm_id' => $farm2->id, 'name' => 'Blok Selatan · Bawang Merah'],
            [
                'area' => 4200,
                'area_unit' => 'm2',
                'soil_type' => 'Latosol Gembur',
                'soil_description' => 'Bedengan tinggi dengan parit drainase antisipasi hujan deras.',
                'status' => PlotStatus::Active,
                'geometry' => [
                    'type' => 'Polygon',
                    'color' => '#8b5cf6',
                    'area_m2' => 4215,
                    'perimeter_m' => 264,
                    'coordinates' => [
                        [-7.09295, 107.44895],
                        [-7.09295, 107.44985],
                        [-7.09365, 107.44985],
                        [-7.09365, 107.44895],
                    ],
                ],
            ],
        );

        foreach (['Bedengan A1', 'Bedengan A2', 'Bedengan A3', 'Bedengan A4'] as $bedName) {
            Bed::query()->firstOrCreate(['plot_id' => $plotA->id, 'name' => $bedName], ['area' => 140]);
        }
        foreach (['Jalur GH-1', 'Jalur GH-2', 'Jalur GH-3'] as $bedName) {
            Bed::query()->firstOrCreate(['plot_id' => $plotB->id, 'name' => $bedName], ['area' => 150]);
        }
        foreach (['Bedengan C1', 'Bedengan C2', 'Bedengan C3'] as $bedName) {
            Bed::query()->firstOrCreate(['plot_id' => $plotC->id, 'name' => $bedName], ['area' => 160]);
        }
        foreach (['Bedengan S1', 'Bedengan S2'] as $bedName) {
            Bed::query()->firstOrCreate(['plot_id' => $plotCiwidey->id, 'name' => $bedName], ['area' => 200]);
        }

        // 6. Siklus Tanam Aktif + Observasi Lapangan
        $chili = Crop::query()->where('name', 'Chili Pepper')->with('varieties')->firstOrFail();
        $tomato = Crop::query()->where('name', 'Tomato')->with('varieties')->firstOrFail();
        $shallot = Crop::query()->where('name', 'Shallot')->with('varieties')->firstOrFail();

        $cycleChili = CropCycle::query()->updateOrCreate(
            ['farm_id' => $farm1->id, 'plot_id' => $plotA->id, 'cycle_code' => 'D1-CMK-2026-01'],
            [
                'crop_id' => $chili->id,
                'variety_id' => $chili->varieties->first()?->id,
                'planting_date' => now()->subDays(34)->toDateString(),
                'expected_harvest_date' => now()->addDays(61)->toDateString(),
                'initial_population' => 2400,
                'growth_stage' => GrowthStage::LateVegetative,
                'status' => CropCycleStatus::Active,
                'notes' => 'Pertumbuhan cabang produktif merata, irigasi tetes aktif 2x sehari.',
            ],
        );

        $cycleTomato = CropCycle::query()->updateOrCreate(
            ['farm_id' => $farm1->id, 'plot_id' => $plotB->id, 'cycle_code' => 'D1-TMT-2026-01'],
            [
                'crop_id' => $tomato->id,
                'variety_id' => $tomato->varieties->first()?->id,
                'planting_date' => now()->subDays(52)->toDateString(),
                'expected_harvest_date' => now()->addDays(23)->toDateString(),
                'initial_population' => 1600,
                'growth_stage' => GrowthStage::Fruiting,
                'status' => CropCycleStatus::Active,
                'notes' => 'Pembesaran buah tandan ke-3, fertigasi AB-Mix target EC 2.0 mS/cm.',
            ],
        );

        CropCycle::query()->updateOrCreate(
            ['farm_id' => $farm2->id, 'plot_id' => $plotCiwidey->id, 'cycle_code' => 'D1-BWM-2026-01'],
            [
                'crop_id' => $shallot->id,
                'variety_id' => $shallot->varieties->first()?->id,
                'planting_date' => now()->subDays(18)->toDateString(),
                'expected_harvest_date' => now()->addDays(42)->toDateString(),
                'initial_population' => 6500,
                'growth_stage' => GrowthStage::EarlyVegetative,
                'status' => CropCycleStatus::Active,
                'notes' => 'Tunas serempak, aplikasi kompos cair organik tiap 7 hari.',
            ],
        );

        if ($cycleChili->observations()->count() === 0) {
            CropObservation::query()->create([
                'crop_cycle_id' => $cycleChili->id,
                'observation_date' => now()->subDays(6)->toDateString(),
                'plant_age_days' => 28,
                'observed_stage' => GrowthStage::LateVegetative,
                'plant_condition' => PlantCondition::Healthy,
                'symptoms' => ['daun hijau segar', 'cabang Y terbentuk'],
                'notes' => 'Kanopi sehat, tidak ditemukan serangan kutu kebul.',
                'created_by' => $user->id,
            ]);
            CropObservation::query()->create([
                'crop_cycle_id' => $cycleChili->id,
                'observation_date' => now()->subDays(1)->toDateString(),
                'plant_age_days' => 33,
                'observed_stage' => GrowthStage::LateVegetative,
                'plant_condition' => PlantCondition::MildStress,
                'symptoms' => ['ujung daun sedikit melengkung siang hari'],
                'notes' => 'Kelembapan tanah sempat turun ke 39% pukul 13.00, perlu tambahan irigasi singkat.',
                'created_by' => $user->id,
            ]);
        }

        if ($cycleTomato->observations()->count() === 0) {
            CropObservation::query()->create([
                'crop_cycle_id' => $cycleTomato->id,
                'observation_date' => now()->subDays(2)->toDateString(),
                'plant_age_days' => 50,
                'observed_stage' => GrowthStage::Fruiting,
                'plant_condition' => PlantCondition::Excellent,
                'symptoms' => ['buah seragam', 'tidak ada busuk ujung buah'],
                'notes' => 'Kalsium tercukupi, panen perdana diproyeksikan 3 minggu lagi.',
                'created_by' => $user->id,
            ]);
        }

        // 7. Aktivitas Lapangan
        if ($farm1->activities()->count() === 0) {
            $activities = [
                [$plotA->id, ActivityType::LandPrep, now()->subDays(36)->toDateString(), 'Pengolahan bedengan, kapur dolomit & pemasangan mulsa perak-hitam', 150, 'kg'],
                [$plotA->id, ActivityType::Fertilization, now()->subDays(10)->toDateString(), 'Kocor pupuk susulan NPK 16-16-16 + Kalsium Nitrat fase vegetatif lanjut', 25, 'kg'],
                [$plotB->id, ActivityType::Irrigation, now()->subDays(3)->toDateString(), 'Kalibrasi emitter irigasi tetes & flushing saluran fertigasi Greenhouse B', 120, 'liter'],
                [$plotC->id, ActivityType::Composting, now()->subDays(2)->toDateString(), 'Aplikasi kompos kotoran sapi matang & Trichoderma di seluruh bedengan Blok C', 400, 'kg'],
                [$plotB->id, ActivityType::Pruning, now()->subDays(1)->toDateString(), 'Pemangkasan tunas air dan daun bawah tomat untuk sirkulasi udara', null, null],
            ];
            foreach ($activities as [$pid, $type, $date, $desc, $qty, $unit]) {
                FarmActivity::query()->create([
                    'farm_id' => $farm1->id,
                    'plot_id' => $pid,
                    'user_id' => $user->id,
                    'activity_type' => $type,
                    'activity_date' => $date,
                    'description' => $desc,
                    'quantity' => $qty,
                    'unit' => $unit,
                ]);
            }
        }

        // 8. Transaksi Keuangan & Pembiayaan Lahan Lengkap (3 Bulan)
        if ($farm1->transactions()->count() === 0) {
            $transactions = [
                [$plotA->id, $cycleChili->id, 'expense', 'equipment', 'Olah Tanah Traktor & Pembuatan Bedengan Blok A', now()->subMonths(2)->format('Y-m-12'), 2, 'hari', 450000, 900000, 'cash', 'Kelompok Jasa Traktor Lembang'],
                [$plotA->id, $cycleChili->id, 'expense', 'seed', 'Pembelian Bibit Cabai Merah Keriting Unggul', now()->subMonths(2)->format('Y-m-18'), 2500, 'batang', 450, 1125000, 'transfer', 'Nursery Agro Mandiri'],
                [$plotA->id, $cycleChili->id, 'expense', 'fertilizer', 'Belanja Pupuk NPK Mutiara 16-16-16 & Kalsium', now()->subMonth()->format('Y-m-05'), 6, 'sak', 185000, 1110000, 'cash', 'Kios Tani Subur Lembang'],
                [$plotA->id, $cycleChili->id, 'expense', 'labor', 'Upah 5 Buruh Tanam & Pemasangan Mulsa', now()->subMonth()->format('Y-m-08'), 5, 'HOK', 120000, 600000, 'cash', 'Pak Ujang dkk'],
                [$plotB->id, $cycleTomato->id, 'expense', 'fertilizer', 'Belanja Nutrisi Fertigasi AB-Mix Greenhouse B', now()->subMonth()->format('Y-m-14'), 12, 'set', 145000, 1740000, 'transfer', 'CV Hidroponik Nusantara'],
                [$plotB->id, $cycleTomato->id, 'expense', 'labor', 'Upah 4 Buruh Pruning & Pemasangan Ajir Tomat', now()->subMonth()->format('Y-m-22'), 4, 'HOK', 125000, 500000, 'cash', 'Bu Tati & Tim'],
                [$plotC->id, null, 'expense', 'fertilizer', 'Kompos Kotoran Sapi Matang & Trichoderma Blok C', now()->format('Y-m-01'), 20, 'karung', 35000, 700000, 'cash', 'Koperasi Ternak Cikole'],
                [$plotA->id, $cycleChili->id, 'expense', 'pesticide', 'Pestisida Nabati Mimba & Perekat Organik', now()->format('Y-m-02'), 4, 'liter', 95000, 380000, 'cash', 'Kios Tani Subur Lembang'],
                [null, null, 'expense', 'irrigation_energy', 'Token Listrik Pompa Irigasi & Panel IoT Bulanan', now()->format('Y-m-03'), 1, 'paket', 420000, 420000, 'transfer', 'PLN Prabayar'],
                [$plotB->id, $cycleTomato->id, 'income', 'harvest_sales', 'Penjualan Panen Perdana Tomat Grade A (Greenhouse B)', now()->format('Y-m-04'), 620, 'kg', 16500, 10230000, 'transfer', 'Supermarket Segar Bandung'],
                [$plotC->id, null, 'income', 'harvest_sales', 'Penjualan Melon Organik & Sayur Segar Blok C', now()->subMonth()->format('Y-m-26'), 180, 'kg', 22000, 3960000, 'transfer', 'Pasar Organik Dago'],
            ];

            foreach ($transactions as [$pid, $cid, $type, $cat, $title, $date, $qty, $unit, $price, $amount, $method, $vendor]) {
                FarmTransaction::query()->create([
                    'farm_id' => $farm1->id,
                    'plot_id' => $pid,
                    'crop_cycle_id' => $cid,
                    'created_by' => $user->id,
                    'transaction_type' => $type,
                    'category' => $cat,
                    'title' => $title,
                    'transaction_date' => $date,
                    'quantity' => $qty,
                    'unit' => $unit,
                    'unit_price' => $price,
                    'amount' => $amount,
                    'payment_method' => $method,
                    'vendor_or_worker' => $vendor,
                ]);
            }
        }

        // 9. Perangkat IoT Beroperasi + Data Sensor Historis (Grafik Sparkline)
        $soilType = DeviceType::query()->where('code', 'SOILSENSE')->firstOrFail();
        $envType = DeviceType::query()->where('code', 'ENVIROSENSE')->firstOrFail();
        $waterType = DeviceType::query()->where('code', 'WATERSENSE')->firstOrFail();
        $fertiType = DeviceType::query()->where('code', 'FERTIGATION_MIXER')->firstOrFail();

        $devSoil = $this->upsertDevice($farm1, $plotA, $soilType, 'D1-SOIL-A01', 'SoilSense Blok A (Cabai)', 'wifi_mqtt', 91, -61);
        $devEnv = $this->upsertDevice($farm1, $plotB, $envType, 'D1-ENVIRO-B01', 'EnviroSense Greenhouse B', 'wifi_mqtt', 96, -55);
        $devEnv001 = $this->upsertDevice($farm1, $plotA, $envType, 'AGRONEX-ENV-001', 'AGRONEX EnviroSense 001 (Weather Station Live)', 'wifi_mqtt', 100, -53, 'agronex_env_001_dummy1');
        $devWater = $this->upsertDevice($farm1, $plotB, $waterType, 'D1-WATER-B01', 'WaterSense Tangki AB-Mix', 'wifi_mqtt', 100, -52);
        $devWater00101 = $this->upsertDevice($farm1, $plotA, $waterType, '00101', 'Sensor Air 00101 (WaterSense Live)', 'wifi_mqtt', 100, -54, 'agronex_water_00101_dummy1');
        $devFerti = $this->upsertDevice($farm1, $plotB, $fertiType, 'D1-FERTI-CTRL01', 'Kontroler Irigasi & Fertigasi Utama', 'edge_sync', 100, -50);

        if (SensorMeasurement::query()->where('farm_id', $farm1->id)->count() === 0) {
            $params = SensorParameter::query()->get()->keyBy('code');
            $seriesData = [
                [$devSoil, $plotA, 'soil_moisture', [48.2, 46.8, 45.1, 43.4, 41.9, 44.8, 51.2, 49.6]],
                [$devSoil, $plotA, 'soil_temperature', [21.4, 22.1, 23.5, 24.8, 25.2, 24.0, 22.8, 22.3]],
                [$devSoil, $plotA, 'soil_ph', [6.3, 6.3, 6.4, 6.3, 6.2, 6.3, 6.3, 6.4]],
                [$devSoil, $plotA, 'soil_ec', [1.4, 1.5, 1.5, 1.6, 1.5, 1.6, 1.7, 1.6]],
                [$devEnv, $plotB, 'air_temperature', [20.5, 22.4, 25.1, 27.6, 28.2, 26.4, 23.8, 22.9]],
                [$devEnv, $plotB, 'air_humidity', [82.0, 78.5, 71.2, 66.4, 64.8, 69.5, 74.0, 76.2]],
                [$devEnv, $plotB, 'light_intensity', [12000, 28500, 48000, 62000, 58000, 41000, 24000, 32500]],
                [$devWater, $plotB, 'water_ph', [6.0, 6.1, 6.0, 5.9, 6.0, 6.0, 6.1, 6.0]],
                [$devWater, $plotB, 'water_ec', [1.9, 2.0, 2.0, 2.1, 2.0, 2.0, 1.9, 2.0]],
            ];

            foreach ($seriesData as [$device, $plot, $code, $values]) {
                $param = $params->get($code);
                if ($param === null) {
                    continue;
                }
                foreach ($values as $idx => $val) {
                    $hoursAgo = (count($values) - 1 - $idx) * 2;
                    SensorMeasurement::query()->create([
                        'device_id' => $device->id,
                        'farm_id' => $farm1->id,
                        'plot_id' => $plot->id,
                        'parameter_id' => $param->id,
                        'measured_value' => $val,
                        'unit' => $param->unit,
                        'quality_status' => 'valid',
                        'measured_at' => now()->subHours($hoursAgo),
                    ]);
                }
            }
        }

        // 10. Sistem Otomasi Penyiraman & Pencampuran Pupuk (Fertigasi)
        $dripSys = IrrigationSystem::query()->updateOrCreate(
            ['farm_id' => $farm1->id, 'name' => 'Irigasi Tetes Otomatis Blok A'],
            [
                'plot_id' => $plotA->id,
                'device_id' => $devFerti->id,
                'irrigation_type' => 'drip_irrigation',
                'status' => 'active',
                'max_duration_seconds' => 1200,
                'manual_override_enabled' => true,
            ],
        );

        $dripZone = IrrigationZone::query()->updateOrCreate(
            ['irrigation_system_id' => $dripSys->id, 'name' => 'Zona Drip Cabai A1-A4'],
            [
                'valve_device_id' => $devFerti->id,
                'area' => 6200,
                'crop_cycle_id' => $cycleChili->id,
                'status' => 'idle',
            ],
        );

        if ($dripZone->schedules()->count() === 0) {
            IrrigationSchedule::query()->create([
                'zone_id' => $dripZone->id,
                'name' => 'Siram Pagi Rutin Cabai',
                'schedule_type' => 'time_based',
                'start_time' => '06:30',
                'days_of_week' => [1, 2, 3, 4, 5, 6, 7],
                'duration_seconds' => 480,
                'enabled' => true,
            ]);
            IrrigationSchedule::query()->create([
                'zone_id' => $dripZone->id,
                'name' => 'Otomatis Saat Tanah Kering (< 42%)',
                'schedule_type' => 'sensor_threshold',
                'duration_seconds' => 360,
                'enabled' => true,
                'conditions' => ['parameter' => 'soil_moisture', 'operator' => '<', 'threshold' => 42],
            ]);
            IrrigationEvent::query()->create([
                'zone_id' => $dripZone->id,
                'triggered_by' => 'schedule',
                'triggered_by_user_id' => $user->id,
                'action_mode' => 'irrigation',
                'start_time' => now()->subHours(4),
                'end_time' => now()->subHours(4)->addMinutes(8),
                'planned_duration_seconds' => 480,
                'water_volume_liters' => 320,
                'status' => 'completed',
                'notes' => 'Eksekusi jadwal pagi otomatis berjalan normal.',
            ]);
        }

        $fertiSys = IrrigationSystem::query()->updateOrCreate(
            ['farm_id' => $farm1->id, 'name' => 'Mixer Fertigasi AB-Mix Greenhouse B'],
            [
                'plot_id' => $plotB->id,
                'device_id' => $devFerti->id,
                'irrigation_type' => 'fertigation_mixer',
                'status' => 'active',
                'max_duration_seconds' => 900,
                'manual_override_enabled' => true,
            ],
        );

        $fertiZone = IrrigationZone::query()->updateOrCreate(
            ['irrigation_system_id' => $fertiSys->id, 'name' => 'Zona Fertigasi Tomat GH-B'],
            [
                'valve_device_id' => $devFerti->id,
                'area' => 4850,
                'crop_cycle_id' => $cycleTomato->id,
                'status' => 'idle',
            ],
        );

        if ($fertiZone->schedules()->count() === 0) {
            IrrigationSchedule::query()->create([
                'zone_id' => $fertiZone->id,
                'name' => 'Fertigasi AB-Mix Fase Pembesaran Buah',
                'schedule_type' => 'fertigation_mix',
                'start_time' => '07:15',
                'days_of_week' => [1, 3, 5, 7],
                'duration_seconds' => 300,
                'enabled' => true,
                'fertigation_recipe' => [
                    'target_ec' => 2.0,
                    'target_ph' => 6.0,
                    'stock_a_ml' => 60,
                    'stock_b_ml' => 60,
                ],
            ]);
            IrrigationEvent::query()->create([
                'zone_id' => $fertiZone->id,
                'triggered_by' => 'manual',
                'triggered_by_user_id' => $user->id,
                'action_mode' => 'fertigation',
                'start_time' => now()->subHours(6),
                'end_time' => now()->subHours(6)->addMinutes(5),
                'planned_duration_seconds' => 300,
                'water_volume_liters' => 180,
                'fertigation_details' => ['target_ec' => 2.0, 'target_ph' => 6.0, 'stock_a_ml' => 60, 'stock_b_ml' => 60],
                'status' => 'completed',
                'notes' => 'Pencampuran pupuk AB-Mix otomatis stabil di EC 2.0 mS/cm.',
            ]);
        }

        // 11. Contoh Rekomendasi Keputusan ACRE + Umpan Balik Petani
        if (Recommendation::query()->where('farm_id', $farm1->id)->count() === 0) {
            $rec = Recommendation::query()->create([
                'farm_id' => $farm1->id,
                'plot_id' => $plotA->id,
                'crop_cycle_id' => $cycleChili->id,
                'created_by' => $user->id,
                'title' => 'Optimasi Irigasi Siang & Persiapan Fase Pembungaan Cabai (34 HST)',
                'mode' => 'precision',
                'condition_summary' => 'Cabai Merah Keriting di Blok A (34 HST) dalam fase vegetatif lanjut menjelang pembungaan. Sensor SoilSense mencatat kelembapan tanah stabil di 49.6% (pH 6.4, EC 1.6 mS/cm), namun sempat turun ke 39% pada siang hari.',
                'analysis' => [
                    'findings' => [
                        'Kelembapan tanah siang hari turun di bawah ambang nyaman 42% akibat radiasi cahaya tinggi.',
                        'pH tanah 6.4 dan EC 1.6 mS/cm berada dalam rentang ideal serapan hara kalium dan kalsium.',
                    ],
                    'potential_risks' => ['Risiko kerontokan bakal bunga bila kelembapan zona akar berfluktuasi tajam.'],
                    'uncertainties' => ['Prakiraan curah hujan mikro sore hari perlu dipantau dari stasiun cuaca.'],
                ],
                'structured_output' => [
                    'regenerative_considerations' => [
                        'Tambahkan trichokompos tipis di pangkal lubang tanam untuk menjaga kelembapan dan mikroba perakaran.',
                    ],
                    'follow_up' => [
                        'monitoring_interval' => '24 jam',
                        'indicators' => ['Kelembapan tanah siang hari (>45%)', 'Kesegaran pucuk daun muda'],
                    ],
                ],
                'risk_level' => 'moderate',
                'recommendation_type' => 'irrigation',
                'status' => 'implemented',
                'confidence_level' => 'high',
                'human_validation_required' => false,
            ]);

            RecommendationAction::query()->create([
                'recommendation_id' => $rec->id,
                'action_name' => 'Aktifkan penyiraman tetes singkat tambahan pukul 12:30 WIB',
                'description' => 'Menjaga kestabilan kelembapan zona akar di kisaran 48–58% saat penguapan puncak.',
                'timing' => 'Pukul 12:30 WIB (6 menit)',
                'quantity' => 6,
                'unit' => 'menit',
                'safety_notes' => ['Pastikan batas durasi otomatis maksimal 1200 detik tetap aktif.'],
            ]);

            RecommendationEvidence::query()->create([
                'recommendation_id' => $rec->id,
                'evidence_type' => 'sensor_telemetry',
                'excerpt' => 'Snapshot SoilSense Blok A: Kelembapan 49.6%, Suhu Tanah 22.3°C, pH 6.4, EC 1.6 mS/cm.',
                'relevance_score' => 1.0,
            ]);
            RecommendationEvidence::query()->create([
                'recommendation_id' => $rec->id,
                'evidence_type' => 'expert_validated_practice',
                'excerpt' => 'SOP Irigasi Tetes Cabai Fase Vegetatif Lanjut (target kelembapan 45–65%).',
                'relevance_score' => 0.92,
            ]);

            RecommendationFeedback::query()->create([
                'recommendation_id' => $rec->id,
                'user_id' => $user->id,
                'action_taken' => true,
                'implementation_date' => now()->toDateString(),
                'result' => 'positive',
                'farmer_feedback' => 'Setelah tambahan siram 6 menit siang hari, pucuk daun cabai tidak lagi melengkung dan tanah stabil di 50%.',
            ]);
        }

        // 12. Survei Sensor Portable (Soil 25 Titik, Water 5 Titik, Lingkungan 9 Titik)
        if (PortableSamplingSession::query()->where('farm_id', $farm1->id)->count() === 0) {
            /** @var PortableSamplingService $portableService */
            $portableService = app(PortableSamplingService::class);
            $req = Request::create('/');

            // a) Soil Portable — 25 titik pada Blok A · Cabai Merah Keriting
            $soilSession = $portableService->createSession($farm1, $plotA, $user, [
                'sensor_domain' => 'soil',
                'sampling_pattern' => 'grid_25',
                'title' => 'Survei Soil Portable Blok A (25 Titik Presisi)',
                'crop_name' => 'Cabai Merah Keriting',
                'plant_age_days' => 34,
            ], $req);

            $soilBatch = [];
            for ($i = 1; $i <= 25; $i++) {
                // Simulasi 3 titik sisi barat (T4, T12, T19) lebih kering & sedikit asam
                $isHotspot = in_array($i, [4, 12, 19], true);
                $soilBatch[] = [
                    'point_number' => $i,
                    'readings' => [
                        'soil_moisture' => $isHotspot ? 37.5 : round(48 + (($i * 3) % 11), 1),
                        'soil_ph' => $isHotspot ? 5.5 : round(6.1 + (($i % 5) * 0.1), 1),
                        'soil_ec' => $isHotspot ? 1.2 : round(1.4 + (($i % 4) * 0.1), 1),
                        'soil_temperature' => round(22.0 + (($i % 4) * 0.4), 1),
                    ],
                    'notes' => $isHotspot ? 'Sisi miring cepat mengering & sedikit asam' : null,
                ];
            }
            $portableService->batchRecordPoints($soilSession, $soilBatch);

            // b) Water Portable — 5 titik sumber air & tangki fertigasi
            $waterSession = $portableService->createSession($farm1, $plotB, $user, [
                'sensor_domain' => 'water',
                'sampling_pattern' => 'w_5',
                'title' => 'Survei Water Portable Tangki & Saluran Drip (5 Titik)',
                'crop_name' => 'Tomat Greenhouse',
                'plant_age_days' => 52,
            ], $req);

            $portableService->batchRecordPoints($waterSession, [
                ['point_number' => 1, 'readings' => ['water_ph' => 6.1, 'water_ec' => 1.9, 'dissolved_oxygen' => 6.8]],
                ['point_number' => 2, 'readings' => ['water_ph' => 6.0, 'water_ec' => 2.0, 'dissolved_oxygen' => 6.6]],
                ['point_number' => 3, 'readings' => ['water_ph' => 6.2, 'water_ec' => 2.0, 'dissolved_oxygen' => 6.7]],
                ['point_number' => 4, 'readings' => ['water_ph' => 6.0, 'water_ec' => 2.1, 'dissolved_oxygen' => 6.5]],
                ['point_number' => 5, 'readings' => ['water_ph' => 6.1, 'water_ec' => 2.0, 'dissolved_oxygen' => 6.6]],
            ]);

            // c) Lingkungan Portable — 9 titik iklim mikro kanopi
            $envSession = $portableService->createSession($farm1, $plotB, $user, [
                'sensor_domain' => 'environment',
                'sampling_pattern' => 'grid_9',
                'title' => 'Survei Lingkungan Portable Greenhouse B (9 Titik)',
                'crop_name' => 'Tomat Greenhouse',
                'plant_age_days' => 52,
            ], $req);

            $envBatch = [];
            for ($i = 1; $i <= 9; $i++) {
                $envBatch[] = [
                    'point_number' => $i,
                    'readings' => [
                        'air_temperature' => round(22.8 + (($i % 3) * 1.1), 1),
                        'air_humidity' => $i === 8 ? 84.5 : round(72.0 + (($i % 4) * 2.0), 1),
                        'light_intensity' => 31000 + ($i * 1200),
                    ],
                ];
            }
            $portableService->batchRecordPoints($envSession, $envBatch);
        }
    }

    private function upsertDevice(
        Farm $farm,
        Plot $plot,
        DeviceType $type,
        string $code,
        string $name,
        string $connectivity,
        float $battery,
        int $signal,
        ?string $fixedToken = null,
    ): Device {
        $device = Device::query()->updateOrCreate(
            ['device_code' => $code],
            [
                'farm_id' => $farm->id,
                'plot_id' => $plot->id,
                'device_type_id' => $type->id,
                'device_name' => $name,
                'hardware_version' => 'TERRA-v2.1',
                'firmware_version' => '1.4.2',
                'connectivity_type' => $connectivity,
                'status' => 'online',
                'last_seen_at' => now()->subMinutes(2),
            ],
        );

        if ($fixedToken !== null) {
            DeviceCredential::query()->firstOrCreate(
                [
                    'device_id' => $device->id,
                    'credential_hash' => hash('sha256', $fixedToken),
                ],
                [
                    'credential_type' => 'api_token',
                ],
            );
        } elseif ($device->credentials()->count() === 0) {
            DeviceCredential::query()->create([
                'device_id' => $device->id,
                'credential_type' => 'device_token',
                'credential_hash' => hash('sha256', 'seed_demo_'.$code),
            ]);
        }

        if ($device->healthLogs()->count() === 0) {
            DeviceHealthLog::query()->create([
                'device_id' => $device->id,
                'battery_level' => $battery,
                'signal_strength' => $signal,
                'uptime_seconds' => 172800,
                'health_status' => 'healthy',
                'recorded_at' => now()->subMinutes(2),
            ]);
        }

        return $device;
    }
}
