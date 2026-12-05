<?php

namespace App\Services\Decision;

use App\Models\Farm;
use App\Models\Plot;
use App\Models\PortableSamplingSession;
use App\Models\SensorMeasurement;

class QuickFieldDecisionService
{
    /**
     * Synthesize ALL sensors (fixed IoT + latest portable surveys) with simple farmer input
     * into immediate, actionable decisions (grams of fertilizer, land, water, environment, organic & regenerative).
     *
     * @param  array<string, mixed>  $input
     * @return array<string, mixed>
     */
    public function evaluate(Farm $farm, ?Plot $plot, array $input): array
    {
        $cropName = trim((string) ($input['crop_name'] ?? 'Cabai Merah'));
        $ageValue = max(0, (int) ($input['age_value'] ?? 1));
        $ageUnit = (string) ($input['age_unit'] ?? 'weeks');
        $ageDays = $ageUnit === 'weeks' ? $ageValue * 7 : $ageValue;
        $ageWeeks = max(1, (int) ceil(max(1, $ageDays) / 7));

        $activeCycle = $plot !== null
            ? $plot->cropCycles()->where('status', 'active')->first()
            : $farm->cropCycles()->where('status', 'active')->first();

        $plantCount = isset($input['plant_count']) && (int) $input['plant_count'] > 0
            ? (int) $input['plant_count']
            : ($activeCycle?->initial_population ?: 1000);

        // 1. Kumpulkan data terbaru dari seluruh sensor tetap (IoT) & sesi Portable terbaru
        $snapshot = $this->collectAllSensorSnapshot($farm, $plot);
        $phase = $this->resolveGrowthPhase($cropName, $ageDays);

        // 2. Susun Keputusan Pupuk & Dosis Konkret (gram/tanaman + total kg)
        $fertilizerDecision = $this->buildFertilizerDecision($cropName, $phase, $ageDays, $plantCount, $snapshot);

        // 3. Susun Keputusan Lahan & Tanah (pH, kelembapan, EC, titik bermasalah portable)
        $landDecision = $this->buildLandDecision($farm, $plot, $snapshot);

        // 4. Susun Keputusan Air & Larutan Nutrisi
        $waterDecision = $this->buildWaterDecision($snapshot);

        // 5. Susun Keputusan Lingkungan, Cuaca & Lokasi
        $environmentDecision = $this->buildEnvironmentDecision($farm, $snapshot);

        // 6. Rekomendasi Organik & Rekomendasi Regeneratif (spesifik usia & kondisi)
        $organicPlan = $this->buildOrganicRecommendation($cropName, $phase, $plantCount, $snapshot);
        $regenerativePlan = $this->buildRegenerativeRecommendation($farm, $plot, $phase, $snapshot);

        $urgentFlags = array_merge(
            $landDecision['warnings'],
            $waterDecision['warnings'],
            $environmentDecision['warnings'],
        );

        $overallStatus = count($urgentFlags) >= 2
            ? 'Tindakan Segera'
            : (count($urgentFlags) === 1 ? 'Perlu Penyesuaian' : 'Kondisi Baik & Siap Eksekusi');

        return [
            'ringkasan' => [
                'farm_name' => $farm->name,
                'plot_name' => $plot?->name ?? 'Seluruh Lahan',
                'lokasi' => $farm->location ?? 'Lokasi belum diisi',
                'elevasi_mdpl' => $farm->elevation,
                'tanaman' => $cropName,
                'usia_hari' => $ageDays,
                'usia_minggu' => $ageWeeks,
                'fase_tumbuh' => $phase['label'],
                'populasi_tanaman' => $plantCount,
                'status_keseluruhan' => $overallStatus,
                'jumlah_peringatan' => count($urgentFlags),
                'sumber_data' => $snapshot['sources_summary'],
            ],
            'keputusan_pupuk' => $fertilizerDecision,
            'keputusan_lahan' => $landDecision,
            'keputusan_air' => $waterDecision,
            'keputusan_lingkungan' => $environmentDecision,
            'rekomendasi_organik' => $organicPlan,
            'rekomendasi_regeneratif' => $regenerativePlan,
            'sensor_terpakai' => $snapshot['values'],
        ];
    }

    /**
     * Combine fixed IoT measurements and latest completed/active Portable survey averages.
     *
     * @return array{values: array<string, float|null>, portable_anomalies: array<string, array<int, string>>, sources_summary: array<string, mixed>}
     */
    protected function collectAllSensorSnapshot(Farm $farm, ?Plot $plot): array
    {
        $values = [
            'soil_moisture' => null,
            'soil_ph' => null,
            'soil_ec' => null,
            'soil_temperature' => null,
            'nitrogen' => null,
            'phosphorus' => null,
            'potassium' => null,
            'water_ph' => null,
            'water_ec' => null,
            'dissolved_oxygen' => null,
            'air_temperature' => null,
            'air_humidity' => null,
            'light_intensity' => null,
        ];

        $iotQuery = SensorMeasurement::query()
            ->with('parameter:id,code')
            ->where('farm_id', $farm->id)
            ->orderByDesc('measured_at')
            ->orderByDesc('id')
            ->limit(80);

        $iotRows = $iotQuery->get()->unique('parameter_id');
        $iotCount = 0;
        $iotMeasuredAt = [];

        foreach ($iotRows as $row) {
            $code = $row->parameter?->code;
            if ($code !== null && array_key_exists($code, $values)) {
                $values[$code] = (float) $row->measured_value;
                $iotMeasuredAt[$code] = $row->measured_at;
                $iotCount++;
            }
        }

        // Gabungkan rata-rata dari Survei Portable terbaru per domain (Soil / Water / Environment)
        $portableUsed = [];
        $portableAnomalies = ['soil' => [], 'water' => [], 'environment' => []];

        foreach (['soil', 'water', 'environment'] as $domain) {
            $sessionQuery = PortableSamplingSession::query()
                ->where('farm_id', $farm->id)
                ->where('sensor_domain', $domain)
                ->where('recorded_points', '>', 0)
                ->orderByDesc('updated_at');

            if ($plot !== null) {
                $plotSession = (clone $sessionQuery)->where('plot_id', $plot->id)->first();
                $session = $plotSession ?? $sessionQuery->first();
            } else {
                $session = $sessionQuery->first();
            }

            if ($session === null || ! is_array($session->summary_stats)) {
                continue;
            }

            $portableUsed[$domain] = [
                'session_id' => $session->id,
                'title' => $session->title,
                'recorded_points' => $session->recorded_points,
                'target_points' => $session->target_points,
            ];

            $averages = $session->summary_stats['averages'] ?? [];
            foreach ($averages as $metric => $avgVal) {
                if (is_numeric($avgVal) && array_key_exists($metric, $values)) {
                    // Gunakan data terbaru: jika sensor IoT real-time lebih baru dari sesi Portable, prioritaskan IoT!
                    $iotTime = $iotMeasuredAt[$metric] ?? null;
                    if ($iotTime === null || ($session->updated_at !== null && $session->updated_at->greaterThan($iotTime))) {
                        $values[$metric] = round((float) $avgVal, 2);
                    }
                }
            }

            $portableAnomalies[$domain] = $session->summary_stats['anomaly_points'] ?? [];
        }

        return [
            'values' => $values,
            'portable_anomalies' => $portableAnomalies,
            'sources_summary' => [
                'iot_parameters_count' => $iotCount,
                'portable_sessions' => $portableUsed,
            ],
        ];
    }

    /**
     * @return array{code: string, label: string, npk_ratio: string, base_gram: float, focus: string}
     */
    protected function resolveGrowthPhase(string $cropName, int $ageDays): array
    {
        $isLeafyOrShort = str_contains(strtolower($cropName), 'bawang') || str_contains(strtolower($cropName), 'sawi') || str_contains(strtolower($cropName), 'selada');

        if ($ageDays <= 10) {
            return [
                'code' => 'establishment',
                'label' => 'Adaptasi Bibit & Perakaran Awal (Minggu 1)',
                'npk_ratio' => 'NPK 16-16-16 (dosis ringan) + Asam Humat / Pupuk Fosfat',
                'base_gram' => $isLeafyOrShort ? 1.5 : 2.5,
                'focus' => 'merangsang perakaran baru dan pemulihan stres pindah tanam',
            ];
        }

        if ($ageDays <= 28) {
            return [
                'code' => 'early_vegetative',
                'label' => 'Pertumbuhan Vegetatif Awal',
                'npk_ratio' => 'NPK Seimbang 16-16-16 + Kalsium Nitrat',
                'base_gram' => $isLeafyOrShort ? 3.0 : 5.0,
                'focus' => 'pembentukan batang kokoh, tunas, dan daun hijau optimal',
            ];
        }

        if ($ageDays <= 45) {
            return [
                'code' => 'late_vegetative',
                'label' => 'Vegetatif Lanjut & Persiapan Bunga',
                'npk_ratio' => 'NPK 16-16-16 + MKP (Fosfor & Kalium)',
                'base_gram' => $isLeafyOrShort ? 4.0 : 8.0,
                'focus' => 'memperkuat percabangan produktif dan merangsang bakal bunga',
            ];
        }

        if ($ageDays <= 70) {
            return [
                'code' => 'generative',
                'label' => 'Pembungaan & Pembesaran Buah/Umbi',
                'npk_ratio' => 'NPK Grower / Tinggi Kalium (15-9-20) + KNO3 Putih + Kalsium Boron',
                'base_gram' => $isLeafyOrShort ? 4.5 : 10.0,
                'focus' => 'mencegah rontok bunga, membesarkan buah/umbi, dan menjaga rasa',
            ];
        }

        return [
            'code' => 'ripening',
            'label' => 'Pematangan & Masa Panen Berkelanjutan',
            'npk_ratio' => 'KNO3 Putih / Kalium Sulfat (ZK) + Kalsium',
            'base_gram' => 7.0,
            'focus' => 'menjaga kualitas panen, bobot buah, dan ketahanan simpan',
        ];
    }

    /**
     * @param  array<string, mixed>  $phase
     * @param  array<string, mixed>  $snapshot
     * @return array<string, mixed>
     */
    protected function buildFertilizerDecision(
        string $cropName,
        array $phase,
        int $ageDays,
        int $plantCount,
        array $snapshot,
    ): array {
        $v = $snapshot['values'];
        $gramPerPlant = (float) $phase['base_gram'];
        $notes = [];

        if ($v['soil_ec'] !== null && $v['soil_ec'] > 2.4) {
            $gramPerPlant = round($gramPerPlant * 0.65, 1);
            $notes[] = "EC tanah terukur tinggi ({$v['soil_ec']} mS/cm): dosis pupuk kimia diturunkan 35% agar akar tidak stres garam.";
        } elseif ($v['soil_ec'] !== null && $v['soil_ec'] < 0.8 && $ageDays > 10) {
            $gramPerPlant = round($gramPerPlant * 1.15, 1);
            $notes[] = "EC tanah tergolong rendah ({$v['soil_ec']} mS/cm): dosis dinaikkan sedikit secara bertahap untuk mencukupi hara.";
        }

        if ($v['soil_ph'] !== null && $v['soil_ph'] < 5.7) {
            $notes[] = "pH tanah asam ({$v['soil_ph']}): serapan NPK kurang maksimal. Wajib netralkan dengan Dolomit terlebih dahulu sebelum pemupukan utama.";
        }

        $totalKg = round(($gramPerPlant * $plantCount) / 1000, 2);
        $waterLiters = round(($plantCount * 200) / 1000, 0);
        $method = $ageDays <= 21
            ? "Sistem kocor (larutkan {$totalKg} kg pupuk ke ±{$waterLiters} liter air, siram 200 ml per pangkal tanaman)"
            : 'Kocor / fertigasi tetes di zona akar (atau tugal berjarak 10 cm dari batang, lalu siram air secukupnya)';

        return [
            'judul' => "Rekomendasi Pupuk {$cropName} ({$phase['label']})",
            'jenis_pupuk' => $phase['npk_ratio'],
            'dosis_per_tanaman' => "{$gramPerPlant} gram / tanaman",
            'estimasi_total_kebun' => "{$totalKg} kg (untuk {$plantCount} tanaman)",
            'frekuensi' => $ageDays <= 14 ? '1 kali seminggu (dosis ringan)' : 'Setiap 7–10 hari sekali',
            'waktu_terbaik' => 'Pagi pukul 06:30 – 08:30 WIB saat tanah lembap',
            'cara_aplikasi' => $method,
            'tujuan' => ucfirst((string) $phase['focus']).'.',
            'catatan_penyesuaian' => $notes,
        ];
    }

    /**
     * @param  array<string, mixed>  $snapshot
     * @return array<string, mixed>
     */
    protected function buildLandDecision(Farm $farm, ?Plot $plot, array $snapshot): array
    {
        $v = $snapshot['values'];
        $anomalies = $snapshot['portable_anomalies']['soil'] ?? [];
        $actions = [];
        $warnings = [];

        if ($v['soil_moisture'] !== null) {
            if ($v['soil_moisture'] < 40) {
                $warnings[] = "Kelembapan tanah rendah ({$v['soil_moisture']}%).";
                $actions[] = 'Segera lakukan penyiraman 10–15 menit pagi & sore hingga kelembapan kembali ke kisaran 50–65%.';
            } elseif ($v['soil_moisture'] > 78) {
                $warnings[] = "Tanah terlalu basah ({$v['soil_moisture']}%).";
                $actions[] = 'Tunda penyiraman 24 jam dan periksa parit drainase bedengan agar akar tidak busuk.';
            } else {
                $actions[] = "Kelembapan tanah ideal ({$v['soil_moisture']}%): pertahankan jadwal irigasi rutin 6–8 menit pagi hari.";
            }
        } else {
            $actions[] = 'Belum ada pembacaan sensor tanah; cek manual dengan mengepal tanah zona akar (usahakan lembap tidak becek).';
        }

        if ($v['soil_ph'] !== null) {
            if ($v['soil_ph'] < 5.8) {
                $warnings[] = "pH tanah terlalu asam ({$v['soil_ph']}).";
                $actions[] = 'Taburkan Kapur Dolomit 100–150 gram/m² di bedengan (atau kocor kapur pertanian 5 g/L air) untuk menaikkan pH menuju 6,2–6,6.';
            } elseif ($v['soil_ph'] > 7.2) {
                $warnings[] = "pH tanah terlalu basa ({$v['soil_ph']}).";
                $actions[] = 'Tambahkan kompos matang / bahan organik dan belerang pertanian dosis ringan untuk menurunkan pH perlahan.';
            } else {
                $actions[] = "pH tanah sangat baik ({$v['soil_ph']}): serapan unsur hara NPK & mikro berada pada zona optimal.";
            }
        }

        if ($anomalies !== []) {
            $pointsList = implode(', ', array_slice($anomalies, 0, 8));
            $actions[] = "Prioritas titik survei Portable bermasalah: fokuskan perbaikan tanah pada titik {$pointsList}.";
        }

        return [
            'jenis_tanah' => $plot?->soil_type ?? 'Belum ditentukan',
            'kelembapan_tanah' => $v['soil_moisture'],
            'ph_tanah' => $v['soil_ph'],
            'ec_tanah' => $v['soil_ec'],
            'suhu_tanah' => $v['soil_temperature'],
            'titik_perlu_perhatian' => $anomalies,
            'tindakan' => $actions,
            'warnings' => $warnings,
        ];
    }

    /**
     * @param  array<string, mixed>  $snapshot
     * @return array<string, mixed>
     */
    protected function buildWaterDecision(array $snapshot): array
    {
        $v = $snapshot['values'];
        $actions = [];
        $warnings = [];

        if ($v['water_ph'] !== null) {
            if ($v['water_ph'] < 5.5) {
                $warnings[] = "pH air irigasi terlalu asam ({$v['water_ph']}).";
                $actions[] = 'Naikkan pH air baku dengan pH Up atau aerasi sebelum digunakan untuk melarutkan pupuk.';
            } elseif ($v['water_ph'] > 7.2) {
                $warnings[] = "pH air irigasi terlalu basa ({$v['water_ph']}).";
                $actions[] = 'Turunkan pH air menuju 6,0–6,5 (menggunakan asam sitrat / pH Down secukupnya) agar pupuk tidak mengendap di pipa drip.';
            } else {
                $actions[] = "pH air irigasi ideal ({$v['water_ph']}): langsung aman untuk penyiraman dan pelarutan pupuk.";
            }
        }

        if ($v['water_ec'] !== null) {
            if ($v['water_ec'] > 2.6) {
                $warnings[] = "Kepekatan EC larutan tinggi ({$v['water_ec']} mS/cm).";
                $actions[] = 'Encerkan tangki nutrisi dengan air baku bersih hingga EC turun di bawah 2,2 mS/cm.';
            } else {
                $actions[] = "Kepekatan larutan nutrisi terukur {$v['water_ec']} mS/cm (aman untuk kocor/fertigasi).";
            }
        }

        if ($actions === []) {
            $actions[] = 'Gunakan air bersih dengan pH 6,0–6,8; lakukan survei Water Portable pada tangki/sumber air seminggu sekali.';
        }

        return [
            'ph_air' => $v['water_ph'],
            'ec_air' => $v['water_ec'],
            'oksigen_terlarut' => $v['dissolved_oxygen'],
            'tindakan' => $actions,
            'warnings' => $warnings,
        ];
    }

    /**
     * @param  array<string, mixed>  $snapshot
     * @return array<string, mixed>
     */
    protected function buildEnvironmentDecision(Farm $farm, array $snapshot): array
    {
        $v = $snapshot['values'];
        $actions = [];
        $warnings = [];

        if ($v['air_temperature'] !== null) {
            if ($v['air_temperature'] > 32) {
                $warnings[] = "Suhu udara panas ({$v['air_temperature']} °C).";
                $actions[] = 'Hindari penyemprotan pupuk daun pada jam 10:00–15:00 WIB; aktifkan misting/siram singkat siang hari untuk menurunkan stres panas.';
            } elseif ($v['air_temperature'] < 16) {
                $actions[] = "Suhu dataran tinggi cukup sejuk ({$v['air_temperature']} °C): berikan siram pagi setelah matahari terbit pukul 07:30 WIB.";
            } else {
                $actions[] = "Suhu udara lingkungan nyaman ({$v['air_temperature']} °C) untuk fotosintesis optimal.";
            }
        }

        if ($v['air_humidity'] !== null && $v['air_humidity'] > 82) {
            $warnings[] = "Kelembapan udara tinggi ({$v['air_humidity']}%).";
            $actions[] = 'Risiko jamur daun/antraknosa meningkat: jaga jarak tanam, pangkas daun bawah yang lembap, dan hindari menyiram tajuk di sore hari.';
        }

        if ($farm->elevation !== null) {
            $zone = $farm->elevation >= 1000 ? 'Dataran Tinggi' : ($farm->elevation >= 400 ? 'Dataran Menengah' : 'Dataran Rendah');
            $actions[] = "Konteks Lokasi ({$zone} · {$farm->elevation} mdpl): sesuaikan varietas & jadwal semprot preventif embun.";
        }

        if ($actions === []) {
            $actions[] = 'Lakukan pengukuran Lingkungan Portable (suhu, RH, cahaya) di tengah & pinggir blok pada pukul 10:00 WIB.';
        }

        return [
            'suhu_udara' => $v['air_temperature'],
            'kelembapan_udara' => $v['air_humidity'],
            'intensitas_cahaya' => $v['light_intensity'],
            'elevasi_mdpl' => $farm->elevation,
            'tindakan' => $actions,
            'warnings' => $warnings,
        ];
    }

    /**
     * @param  array<string, mixed>  $phase
     * @param  array<string, mixed>  $snapshot
     * @return array<int, array{aksi: string, takaran: string, manfaat: string}>
     */
    protected function buildOrganicRecommendation(string $cropName, array $phase, int $plantCount, array $snapshot): array
    {
        $pocLiters = round(($plantCount * 15) / 1000, 1);

        return [
            [
                'aksi' => "Kocor Pupuk Organik Cair (POC) / Asam Humat untuk {$cropName}",
                'takaran' => "10–15 ml / liter air (estimasi ±{$pocLiters} L konsentrat POC untuk {$plantCount} tanaman)",
                'manfaat' => 'Mempercepat pembentukan akar rambut, meningkatkan serapan hara, dan memperbaiki struktur tanah.',
            ],
            [
                'aksi' => 'Aplikasi Agen Hayati Trichoderma / PGPR di Zona Perakaran',
                'takaran' => '5 gram / lubang tanam atau kocor 10 gram/liter tiap 14 hari',
                'manfaat' => 'Melindungi akar muda dari layu fusarium & busuk pangkal batang secara alami.',
            ],
            [
                'aksi' => 'Semprot Preventif Pestisida Nabati (Minyak Mimba / Bawang Putih)',
                'takaran' => '2–3 ml / liter air pada sore hari (pukul 16:30 WIB)',
                'manfaat' => 'Menekan populasi awal hama trips, kutu daun, dan kutu kebul tanpa merusak musuh alami.',
            ],
        ];
    }

    /**
     * @param  array<string, mixed>  $phase
     * @param  array<string, mixed>  $snapshot
     * @return array<int, array{aksi: string, detail: string}>
     */
    protected function buildRegenerativeRecommendation(Farm $farm, ?Plot $plot, array $phase, array $snapshot): array
    {
        return [
            [
                'aksi' => 'Penutupan Permukaan Tanah (Mulsa Organik / Jerami)',
                'detail' => 'Pertahankan lapisan mulsa organik 3–5 cm di bedengan untuk menurunkan penguapan air 30%, menjaga suhu tanah stabil, dan memberi makan mikroba tanah.',
            ],
            [
                'aksi' => 'Penambahan Kompos Matang Kaya Karbon Organik',
                'detail' => 'Tambahkan kompos kotoran ternak terfermentasi sempurna 0,5–1 kg per titik/meter bedengan secara berkala agar ketergantungan pupuk kimia turun bertahap 20–30%.',
            ],
            [
                'aksi' => 'Konservasi Air & Pemantauan Berbasis Data',
                'detail' => 'Siram hanya berdasarkan kelembapan tanah nyata (bukan kalender kaku) dan jadwalkan rotasi tanaman legum/bunga refugia di tepi blok untuk menarik predator alami hama.',
            ],
        ];
    }
}
