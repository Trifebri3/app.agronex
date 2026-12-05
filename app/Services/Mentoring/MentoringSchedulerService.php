<?php

namespace App\Services\Mentoring;

use App\Models\CropCycle;
use App\Models\Expert;
use App\Models\Farm;
use App\Models\MentoringRequest;
use App\Models\User;
use App\Services\IAM\AuditLogService;
use App\Services\Notifications\DailyFarmReportService;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Throwable;

class MentoringSchedulerService
{
    public const TOPIC_LABELS = [
        'agronomy' => 'Agronomi & Budidaya Tanaman',
        'pest_disease' => 'Hama, Penyakit & PHT',
        'iot_automation' => 'Sensor IoT & Otomasi Irigasi/Fertigasi',
        'regenerative_soil' => 'Pertanian Regeneratif & Kesehatan Tanah',
        'farm_finance' => 'Manajemen Biaya & Bisnis Usaha Tani',
    ];

    public function __construct(
        public AuditLogService $auditLog,
        public DailyFarmReportService $notifications,
    ) {}

    /**
     * Automatically match an expert and assign the earliest open consultation/field-visit slot.
     *
     * @param  array<string, mixed>  $data
     */
    public function scheduleRequest(
        User $user,
        ?Farm $farm,
        ?CropCycle $cycle,
        array $data,
        Request $request,
    ): MentoringRequest {
        $serviceMode = (string) $data['service_mode'];
        $topic = (string) $data['topic_category'];

        $expert = $this->matchExpert($topic, $serviceMode, $data['expert_id'] ?? null);

        $startDate = ! empty($data['preferred_date'])
            ? Carbon::parse((string) $data['preferred_date'])->startOfDay()
            : now()->addDay()->startOfDay();

        if ($startDate->lt(now()->startOfDay())) {
            $startDate = now()->addDay()->startOfDay();
        }

        $scheduledAt = $this->findEarliestAvailableSlot($expert, $startDate);
        $ticketCode = 'AGX-MNT-'.now()->format('ymd').'-'.strtoupper(Str::random(4));
        $durationMinutes = $serviceMode === 'field_visit' ? 90 : 60;

        $meetingLink = $serviceMode === 'online'
            ? 'https://meet.agronex.id/konsultasi/'.$ticketCode
            : null;

        $locationAddress = $serviceMode === 'field_visit'
            ? ((string) ($data['location_address'] ?? $farm?->location ?? 'Lokasi Lahan (Konfirmasi GPS)'))
            : null;

        $autoNote = $serviceMode === 'online'
            ? "Dijadwalkan otomatis bersama {$expert->name} pada {$scheduledAt->format('d/m/Y H:i')} WIB melalui ruang konsultasi online."
            : "Kunjungan pendampingan lapangan dijadwalkan otomatis bersama {$expert->name} pada {$scheduledAt->format('d/m/Y H:i')} WIB di {$locationAddress}.";

        $record = MentoringRequest::query()->create([
            'ticket_code' => $ticketCode,
            'user_id' => $user->id,
            'farm_id' => $farm?->id,
            'crop_cycle_id' => $cycle?->id,
            'expert_id' => $expert->id,
            'service_mode' => $serviceMode,
            'topic_category' => $topic,
            'title' => (string) $data['title'],
            'description' => (string) $data['description'],
            'preferred_date' => $startDate->toDateString(),
            'scheduled_at' => $scheduledAt,
            'duration_minutes' => $durationMinutes,
            'meeting_link' => $meetingLink,
            'location_address' => $locationAddress,
            'status' => 'scheduled',
            'auto_scheduled' => true,
            'expert_notes' => $autoNote,
        ]);

        $this->auditLog->record(
            action: 'mentoring.auto_scheduled',
            entityType: 'mentoring_request',
            entityId: $record->id,
            user: $user,
            organizationId: $farm?->organization_id,
            farmId: $farm?->id,
            metadata: [
                'ticket_code' => $ticketCode,
                'expert' => $expert->name,
                'service_mode' => $serviceMode,
                'scheduled_at' => $scheduledAt->toIso8601String(),
            ],
            request: $request,
        );

        try {
            $pref = $this->notifications->getOrCreatePreference($user);
            if ($pref->alert_mentoring_enabled) {
                $this->notifications->sendToUser(
                    user: $user,
                    subject: "Konfirmasi Jadwal Pendampingan ({$ticketCode})",
                    message: $autoNote.($meetingLink ? "\nTautan Ruang Konsultasi: {$meetingLink}" : ''),
                    eventType: 'mentoring_scheduled',
                    farmId: $farm?->id,
                );
            }
        } catch (Throwable) {
            // Non-blocking notification dispatch
        }

        return $record->load(['expert', 'farm:id,name,location', 'cropCycle.crop:id,name']);
    }

    protected function matchExpert(string $topic, string $serviceMode, ?string $preferredExpertId): Expert
    {
        if ($preferredExpertId !== null && $preferredExpertId !== '') {
            $chosen = Expert::query()->where('status', 'active')->find($preferredExpertId);
            if ($chosen !== null) {
                return $chosen;
            }
        }

        $targetSpecialty = $topic === 'farm_finance' ? 'regenerative_soil' : $topic;

        $candidates = Expert::query()
            ->where('status', 'active')
            ->get()
            ->filter(fn (Expert $e): bool => in_array($serviceMode, $e->service_modes ?? [], true));

        $exact = $candidates->firstWhere('specialty', $targetSpecialty);
        if ($exact !== null) {
            return $exact;
        }

        return $candidates->first() ?? Expert::query()->where('status', 'active')->firstOrFail();
    }

    protected function findEarliestAvailableSlot(Expert $expert, Carbon $startDate): Carbon
    {
        $allowedDays = $expert->available_days ?: [1, 2, 3, 4, 5, 6];
        $hours = $expert->available_hours ?: ['09:00', '11:00', '14:00', '16:00'];

        for ($dayOffset = 0; $dayOffset < 21; $dayOffset++) {
            $candidateDay = $startDate->copy()->addDays($dayOffset);
            if (! in_array($candidateDay->dayOfWeekIso, $allowedDays, true)) {
                continue;
            }

            foreach ($hours as $hourStr) {
                [$h, $m] = array_map('intval', explode(':', (string) $hourStr));
                $slot = $candidateDay->copy()->setTime($h, $m, 0);

                if ($slot->lte(now()->addHour())) {
                    continue;
                }

                $conflict = MentoringRequest::query()
                    ->where('expert_id', $expert->id)
                    ->whereIn('status', ['scheduled', 'in_progress'])
                    ->whereBetween('scheduled_at', [
                        $slot->copy()->subMinutes(59),
                        $slot->copy()->addMinutes(59),
                    ])
                    ->exists();

                if (! $conflict) {
                    return $slot;
                }
            }
        }

        return $startDate->copy()->addDays(1)->setTime(9, 0, 0);
    }
}
