<?php

namespace App\Services\Decision;

use App\Models\Farm;
use App\Models\Plot;
use App\Models\PortableSamplingPoint;
use App\Models\PortableSamplingSession;
use App\Models\User;
use App\Services\IAM\AuditLogService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class PortableSamplingService
{
    public const PATTERNS = [
        'w_5' => ['count' => 5, 'label' => '5 Titik Cepat (Pola W / Zig-Zag)'],
        'grid_9' => ['count' => 9, 'label' => '9 Titik Grid (3×3)'],
        'grid_16' => ['count' => 16, 'label' => '16 Titik Grid (4×4)'],
        'grid_25' => ['count' => 25, 'label' => '25 Titik Presisi (Grid 5×5)'],
    ];

    public function __construct(public AuditLogService $auditLog) {}

    /**
     * Create a portable sampling session and auto-generate recommended GPS & relative points inside the Plot/Farm.
     *
     * @param  array<string, mixed>  $data
     */
    public function createSession(Farm $farm, ?Plot $plot, User $user, array $data, Request $request): PortableSamplingSession
    {
        $pattern = (string) ($data['sampling_pattern'] ?? 'grid_25');
        $targetCount = self::PATTERNS[$pattern]['count'] ?? 25;
        $domain = (string) $data['sensor_domain'];

        $domainLabel = match ($domain) {
            'water' => 'Water Portable',
            'environment' => 'Lingkungan Portable',
            default => 'Soil Portable',
        };

        $title = ! empty($data['title'])
            ? (string) $data['title']
            : "Survei {$domainLabel} — ".($plot?->name ?? $farm->name)." ({$targetCount} Titik)";

        return DB::transaction(function () use ($farm, $plot, $user, $data, $pattern, $targetCount, $domain, $title, $request): PortableSamplingSession {
            $session = PortableSamplingSession::query()->create([
                'farm_id' => $farm->id,
                'plot_id' => $plot?->id,
                'created_by' => $user->id,
                'sensor_domain' => $domain,
                'title' => $title,
                'sampling_pattern' => $pattern,
                'target_points' => $targetCount,
                'recorded_points' => 0,
                'crop_name' => $data['crop_name'] ?? null,
                'plant_age_days' => isset($data['plant_age_days']) ? (int) $data['plant_age_days'] : null,
                'status' => 'in_progress',
            ]);

            $coords = $this->generateRecommendedPoints($farm, $plot, $pattern);
            foreach ($coords as $idx => $pt) {
                $num = $idx + 1;
                PortableSamplingPoint::query()->create([
                    'session_id' => $session->id,
                    'point_number' => $num,
                    'point_label' => 'T'.$num,
                    'latitude' => $pt['lat'],
                    'longitude' => $pt['lng'],
                    'rel_x' => $pt['rel_x'],
                    'rel_y' => $pt['rel_y'],
                    'condition_flag' => 'pending',
                ]);
            }

            $this->auditLog->record(
                action: 'portable_sampling.created',
                entityType: 'portable_sampling_session',
                entityId: $session->id,
                user: $user,
                organizationId: $farm->organization_id,
                farmId: $farm->id,
                metadata: ['domain' => $domain, 'target_points' => $targetCount, 'plot_id' => $plot?->id],
                request: $request,
            );

            return $session->load(['farm:id,name', 'plot:id,name,geometry', 'points']);
        });
    }

    /**
     * Record readings for a single sampling point and recompute full block stats & action plan.
     *
     * @param  array<string, mixed>  $readings
     */
    public function recordPoint(PortableSamplingPoint $point, array $readings, ?string $notes = null): PortableSamplingSession
    {
        $session = $point->session;
        $cleanReadings = [];
        foreach ($readings as $k => $v) {
            if ($v !== null && $v !== '' && is_numeric($v)) {
                $cleanReadings[(string) $k] = round((float) $v, 2);
            }
        }

        $point->update([
            'readings' => $cleanReadings,
            'condition_flag' => $this->classifyPoint($session->sensor_domain, $cleanReadings),
            'notes' => $notes,
            'measured_at' => now(),
        ]);

        return $this->recomputeSessionAnalysis($session);
    }

    /**
     * Record readings for multiple points at once (e.g. synced from portable probe device or batch entry).
     *
     * @param  array<int, array{point_number: int, readings: array<string, mixed>, notes?: ?string}>  $items
     */
    public function batchRecordPoints(PortableSamplingSession $session, array $items): PortableSamplingSession
    {
        $pointsByNum = $session->points()->get()->keyBy('point_number');

        DB::transaction(function () use ($session, $items, $pointsByNum): void {
            foreach ($items as $item) {
                $pt = $pointsByNum->get((int) $item['point_number']);
                if ($pt === null) {
                    continue;
                }
                $clean = [];
                foreach (($item['readings'] ?? []) as $k => $v) {
                    if ($v !== null && $v !== '' && is_numeric($v)) {
                        $clean[(string) $k] = round((float) $v, 2);
                    }
                }
                $pt->update([
                    'readings' => $clean,
                    'condition_flag' => $this->classifyPoint($session->sensor_domain, $clean),
                    'notes' => $item['notes'] ?? null,
                    'measured_at' => now(),
                ]);
            }
        });

        return $this->recomputeSessionAnalysis($session);
    }

    public function recomputeSessionAnalysis(PortableSamplingSession $session): PortableSamplingSession
    {
        $points = $session->points()->get();
        $measured = $points->filter(fn (PortableSamplingPoint $p): bool => $p->measured_at !== null && ! empty($p->readings));

        $metricBuckets = [];
        $anomalyPoints = [];
        $optimalCount = 0;

        foreach ($measured as $pt) {
            if ($pt->condition_flag === 'optimal') {
                $optimalCount++;
            } elseif (in_array($pt->condition_flag, ['warning', 'critical'], true)) {
                $anomalyPoints[] = $pt->point_label;
            }

            foreach (($pt->readings ?? []) as $key => $val) {
                if (is_numeric($val)) {
                    $metricBuckets[$key][] = (float) $val;
                }
            }
        }

        $averages = [];
        $ranges = [];
        foreach ($metricBuckets as $metric => $vals) {
            $averages[$metric] = round(array_sum($vals) / count($vals), 2);
            $ranges[$metric] = [
                'min' => round(min($vals), 2),
                'max' => round(max($vals), 2),
            ];
        }

        $recordedCount = $measured->count();
        $uniformityPct = $recordedCount > 0 ? round(($optimalCount / $recordedCount) * 100, 1) : 0.0;

        $summaryStats = [
            'averages' => $averages,
            'ranges' => $ranges,
            'optimal_points_count' => $optimalCount,
            'anomaly_points_count' => count($anomalyPoints),
            'anomaly_points' => $anomalyPoints,
            'uniformity_percent' => $uniformityPct,
        ];

        $actionPlan = $this->buildDomainActionPlan($session->sensor_domain, $summaryStats, $recordedCount, $session->target_points);

        $session->update([
            'recorded_points' => $recordedCount,
            'status' => $recordedCount >= $session->target_points ? 'completed' : 'in_progress',
            'completed_at' => $recordedCount >= $session->target_points ? ($session->completed_at ?? now()) : null,
            'summary_stats' => $summaryStats,
            'action_plan' => $actionPlan,
        ]);

        return $session->fresh(['farm:id,name', 'plot:id,name,geometry', 'points']);
    }

    /**
     * Generate evenly distributed recommended sampling points within Plot/Farm polygon bounds.
     *
     * @return array<int, array{lat: float, lng: float, rel_x: float, rel_y: float}>
     */
    protected function generateRecommendedPoints(Farm $farm, ?Plot $plot, string $pattern): array
    {
        $polyCoords = $plot?->geometry['coordinates'] ?? $farm->geometry['coordinates'] ?? null;

        if (is_array($polyCoords) && count($polyCoords) >= 3) {
            $lats = array_map(fn ($c): float => (float) $c[0], $polyCoords);
            $lngs = array_map(fn ($c): float => (float) $c[1], $polyCoords);
            $minLat = min($lats);
            $maxLat = max($lats);
            $minLng = min($lngs);
            $maxLng = max($lngs);
        } else {
            $centerLat = $farm->latitude ?? -6.8116;
            $centerLng = $farm->longitude ?? 107.6177;
            $minLat = $centerLat - 0.00035;
            $maxLat = $centerLat + 0.00035;
            $minLng = $centerLng - 0.00035;
            $maxLng = $centerLng + 0.00035;
        }

        $relPoints = [];
        if ($pattern === 'w_5') {
            $relPoints = [
                [18, 22],
                [35, 76],
                [50, 32],
                [68, 76],
                [84, 22],
            ];
        } else {
            $side = match ($pattern) {
                'grid_9' => 3,
                'grid_16' => 4,
                default => 5, // grid_25
            };
            for ($r = 0; $r < $side; $r++) {
                for ($c = 0; $c < $side; $c++) {
                    // Zig-zag snake order so farmer walks shortest path across the block!
                    $col = ($r % 2 === 0) ? $c : ($side - 1 - $c);
                    $rx = round(12 + ($col / max(1, $side - 1)) * 76, 2);
                    $ry = round(14 + ($r / max(1, $side - 1)) * 72, 2);
                    $relPoints[] = [$rx, $ry];
                }
            }
        }

        $result = [];
        foreach ($relPoints as [$rx, $ry]) {
            $lat = $maxLat - (($ry / 100) * ($maxLat - $minLat));
            $lng = $minLng + (($rx / 100) * ($maxLng - $minLng));
            $result[] = [
                'lat' => round($lat, 6),
                'lng' => round($lng, 6),
                'rel_x' => $rx,
                'rel_y' => $ry,
            ];
        }

        return $result;
    }

    /**
     * @param  array<string, float>  $readings
     */
    protected function classifyPoint(string $domain, array $readings): string
    {
        if ($readings === []) {
            return 'pending';
        }

        if ($domain === 'soil') {
            $m = $readings['soil_moisture'] ?? null;
            $ph = $readings['soil_ph'] ?? null;
            $ec = $readings['soil_ec'] ?? null;

            if (($m !== null && ($m < 32 || $m > 85)) || ($ph !== null && ($ph < 5.3 || $ph > 7.6)) || ($ec !== null && $ec > 3.0)) {
                return 'critical';
            }
            if (($m !== null && ($m < 42 || $m > 76)) || ($ph !== null && ($ph < 5.8 || $ph > 7.1)) || ($ec !== null && $ec > 2.4)) {
                return 'warning';
            }

            return 'optimal';
        }

        if ($domain === 'water') {
            $ph = $readings['water_ph'] ?? null;
            $ec = $readings['water_ec'] ?? null;
            if (($ph !== null && ($ph < 5.0 || $ph > 7.8)) || ($ec !== null && $ec > 3.2)) {
                return 'critical';
            }
            if (($ph !== null && ($ph < 5.6 || $ph > 7.1)) || ($ec !== null && $ec > 2.5)) {
                return 'warning';
            }

            return 'optimal';
        }

        // environment
        $t = $readings['air_temperature'] ?? null;
        $rh = $readings['air_humidity'] ?? null;
        if (($t !== null && ($t > 35 || $t < 12)) || ($rh !== null && ($rh > 90 || $rh < 35))) {
            return 'critical';
        }
        if (($t !== null && ($t > 31 || $t < 16)) || ($rh !== null && ($rh > 82 || $rh < 45))) {
            return 'warning';
        }

        return 'optimal';
    }

    /**
     * Turn aggregated portable points into concrete "Harus Ngapain" decisions per sensor domain.
     *
     * @param  array<string, mixed>  $stats
     * @return array{headline: string, status: string, steps: array<int, string>, hotspot_note: ?string}
     */
    protected function buildDomainActionPlan(string $domain, array $stats, int $recorded, int $target): array
    {
        if ($recorded === 0) {
            return [
                'headline' => 'Belum ada titik sampel yang dicatat.',
                'status' => 'pending',
                'steps' => ["Mulai ambil sampel di titik T1 hingga T{$target} mengikuti urutan zig-zag pada peta blok."],
                'hotspot_note' => null,
            ];
        }

        $avg = $stats['averages'] ?? [];
        $anomalies = $stats['anomaly_points'] ?? [];
        $steps = [];

        if ($domain === 'soil') {
            $m = $avg['soil_moisture'] ?? null;
            $ph = $avg['soil_ph'] ?? null;
            $ec = $avg['soil_ec'] ?? null;

            if ($m !== null && $m < 42) {
                $steps[] = "Rata-rata kelembapan tanah rendah ({$m}%): lakukan penyiraman 10–15 menit merata, terutama di titik kering.";
            } elseif ($m !== null && $m > 76) {
                $steps[] = "Rata-rata tanah terlalu basah ({$m}%): tunda irigasi & bersihkan saluran pembuangan air bedengan.";
            } elseif ($m !== null) {
                $steps[] = "Kelembapan tanah rata-rata baik ({$m}%): pertahankan pola siram rutin saat ini.";
            }

            if ($ph !== null && $ph < 5.8) {
                $steps[] = "Tanah cenderung asam (rata-rata pH {$ph}): aplikasikan Kapur Dolomit 100–150 g/m² dan kompos matang untuk menaikkan pH ke 6,2–6,6.";
            } elseif ($ph !== null && $ph > 7.2) {
                $steps[] = "pH tanah terlalu basa ({$ph}): tambahkan bahan organik/kompos matang secara berkala.";
            } elseif ($ph !== null) {
                $steps[] = "pH tanah blok ideal (rata-rata {$ph}): pemupukan NPK dan organik akan terserap optimal.";
            }

            if ($ec !== null && $ec > 2.4) {
                $steps[] = "Kadar garam/EC tinggi ({$ec} mS/cm): lakukan flushing air bersih dan kurangi dosis pupuk kimia 30%.";
            }

            $headline = count($anomalies) > 0
                ? "Olah {$recorded} Titik Soil Portable: Ditemukan ".count($anomalies).' titik perlu perbaikan khusus'
                : "Olah {$recorded} Titik Soil Portable: Kondisi tanah blok seragam & optimal ({$stats['uniformity_percent']}%)";
        } elseif ($domain === 'water') {
            $ph = $avg['water_ph'] ?? null;
            $ec = $avg['water_ec'] ?? null;

            if ($ph !== null && $ph > 7.1) {
                $steps[] = "pH air rata-rata {$ph} terlalu basa: turunkan ke 6,0–6,5 sebelum melarutkan pupuk agar nutrisi tidak mengendap.";
            } elseif ($ph !== null && $ph < 5.6) {
                $steps[] = "pH air rata-rata {$ph} terlalu asam: netralkan air baku sebelum penyiraman/fertigasi.";
            } elseif ($ph !== null) {
                $steps[] = "pH air ideal ({$ph}): aman langsung digunakan untuk irigasi maupun campuran nutrisi.";
            }

            if ($ec !== null && $ec > 2.5) {
                $steps[] = "EC air/nutrisi terlalu pekat ({$ec} mS/cm): tambahkan air baku bersih agar akar tidak terbakar.";
            } elseif ($ec !== null) {
                $steps[] = "EC larutan terukur {$ec} mS/cm: sesuai dan siap dialirkan ke blok tanam.";
            }

            $headline = "Olah {$recorded} Titik Water Portable: Kualitas Air & Nutrisi Teranalisa";
        } else {
            $t = $avg['air_temperature'] ?? null;
            $rh = $avg['air_humidity'] ?? null;

            if ($t !== null && $t > 31) {
                $steps[] = "Suhu udara blok cukup panas (rata-rata {$t} °C): tambahkan naungan/misting siang hari dan hindari semprot pupuk daun di terik matahari.";
            } elseif ($t !== null) {
                $steps[] = "Suhu udara lingkungan kondusif (rata-rata {$t} °C).";
            }

            if ($rh !== null && $rh > 82) {
                $steps[] = "Kelembapan udara tinggi ({$rh}%): tingkatkan sirkulasi udara/pemangkasan daun bawah untuk mencegah jamur.";
            } elseif ($rh !== null) {
                $steps[] = "Kelembapan relatif udara seimbang ({$rh}%).";
            }

            $headline = "Olah {$recorded} Titik Lingkungan Portable: Kondisi Iklim Mikro Teranalisa";
        }

        $hotspotNote = count($anomalies) > 0
            ? 'Titik sampel yang perlu perhatian prioritas: '.implode(', ', array_slice($anomalies, 0, 12)).'.'
            : 'Seluruh titik sampel yang diukur berada dalam kisaran normal & seragam.';

        return [
            'headline' => $headline,
            'status' => count($anomalies) > ($recorded * 0.35) ? 'critical' : (count($anomalies) > 0 ? 'warning' : 'optimal'),
            'steps' => $steps,
            'hotspot_note' => $hotspotNote,
        ];
    }
}
