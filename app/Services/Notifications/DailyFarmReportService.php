<?php

namespace App\Services\Notifications;

use App\Enums\CropCycleStatus;
use App\Mail\AgronexNotificationMail;
use App\Models\CropCycle;
use App\Models\Device;
use App\Models\Farm;
use App\Models\FarmTransaction;
use App\Models\IrrigationEvent;
use App\Models\MentoringRequest;
use App\Models\NotificationLog;
use App\Models\NotificationPreference;
use App\Models\SensorMeasurement;
use App\Models\User;
use App\Services\IAM\RbacService;
use Illuminate\Support\Facades\Mail;
use Throwable;

class DailyFarmReportService
{
    public function __construct(
        public FonnteWhatsAppService $whatsapp,
        public RbacService $rbac,
    ) {}

    public function getOrCreatePreference(User $user): NotificationPreference
    {
        return NotificationPreference::query()->firstOrCreate(
            ['user_id' => $user->id],
            [
                'email_enabled' => true,
                'whatsapp_enabled' => true,
                'whatsapp_number' => $this->whatsapp->normalizePhone($user->phone),
                'daily_report_enabled' => true,
                'daily_report_time' => '07:00',
                'alert_sensor_enabled' => true,
                'alert_automation_enabled' => true,
                'alert_mentoring_enabled' => true,
                'whatsapp_chatbot_enabled' => true,
            ],
        );
    }

    /**
     * Compose a simple, readable Indonesian daily operational report for Email & WhatsApp.
     */
    public function composeDailyReportText(User $user): string
    {
        $farmIds = $this->rbac->accessibleFarmIds($user);
        $farms = Farm::query()->whereIn('id', $farmIds)->orderBy('name')->get();
        $dateLabel = now()->translatedFormat('l, d F Y');

        $lines = [
            'LAPORAN HARIAN KEBUN — APP AGRONEX (TERRA)',
            "Tanggal: {$dateLabel}",
            "Akun: {$user->name}",
            '--------------------------------',
        ];

        if ($farms->isEmpty()) {
            $lines[] = 'Belum ada lahan terdaftar di akun Anda. Tambahkan lahan pertama di menu Lahan & Plot.';

            return implode("\n", $lines);
        }

        $activeCycles = CropCycle::query()
            ->whereIn('farm_id', $farmIds)
            ->where('status', CropCycleStatus::Active->value)
            ->with(['crop:id,name', 'farm:id,name', 'plot:id,name'])
            ->limit(6)
            ->get();

        $lines[] = "RINGKASAN LAHAN: {$farms->count()} lahan · {$activeCycles->count()} siklus tanam aktif";

        if ($activeCycles->isNotEmpty()) {
            $lines[] = '';
            $lines[] = 'SIKLUS TANAM AKTIF:';
            foreach ($activeCycles as $cycle) {
                $cropName = $cycle->crop?->name ?? 'Tanaman';
                $plotName = $cycle->plot?->name ?? $cycle->farm?->name ?? 'Lahan';
                $lines[] = "- {$cropName} ({$plotName}): {$cycle->age_days} HST";
            }
        }

        // Latest sensor readings snapshot
        $devicesCount = Device::query()->whereIn('farm_id', $farmIds)->count();
        $onlineCount = Device::query()->whereIn('farm_id', $farmIds)->where('status', 'online')->count();
        $latestSensors = SensorMeasurement::query()
            ->whereIn('farm_id', $farmIds)
            ->with('parameter:id,code,name,unit')
            ->orderByDesc('measured_at')
            ->limit(30)
            ->get()
            ->unique('parameter_id')
            ->take(5);

        $lines[] = '';
        $lines[] = "SENSOR & IOT: {$onlineCount}/{$devicesCount} perangkat online";
        if ($latestSensors->isNotEmpty()) {
            foreach ($latestSensors as $m) {
                $lines[] = "- {$m->parameter->name}: {$m->measured_value} {$m->unit}";
            }
        } else {
            $lines[] = '- Belum ada pembacaan sensor masuk hari ini.';
        }

        // Last 24h irrigation / fertigation events
        $recentAuto = IrrigationEvent::query()
            ->whereHas('zone.system', fn ($q) => $q->whereIn('farm_id', $farmIds))
            ->where('start_time', '>=', now()->subDay())
            ->count();
        $lines[] = '';
        $lines[] = "OTOMASI 24 JAM TERAKHIR: {$recentAuto} eksekusi penyiraman/fertigasi";

        // Current month finance snapshot
        $monthStart = now()->startOfMonth()->toDateString();
        $expense = (float) FarmTransaction::query()
            ->whereIn('farm_id', $farmIds)
            ->where('transaction_type', 'expense')
            ->whereDate('transaction_date', '>=', $monthStart)
            ->sum('amount');
        $income = (float) FarmTransaction::query()
            ->whereIn('farm_id', $farmIds)
            ->where('transaction_type', 'income')
            ->whereDate('transaction_date', '>=', $monthStart)
            ->sum('amount');
        $net = $income - $expense;

        $lines[] = '';
        $lines[] = 'KEUANGAN BULAN INI:';
        $lines[] = '- Total Biaya: Rp '.number_format($expense, 0, ',', '.');
        $lines[] = '- Pemasukan Panen: Rp '.number_format($income, 0, ',', '.');
        $lines[] = '- Selisih Bersih: Rp '.number_format($net, 0, ',', '.');

        // Upcoming mentoring
        $nextMentoring = MentoringRequest::query()
            ->where('user_id', $user->id)
            ->where('status', 'scheduled')
            ->where('scheduled_at', '>=', now())
            ->with('expert:id,name')
            ->orderBy('scheduled_at')
            ->first();

        if ($nextMentoring !== null) {
            $lines[] = '';
            $lines[] = 'PENDAMPINGAN AHLI TERDEKAT:';
            $lines[] = "- {$nextMentoring->title} (".$nextMentoring->scheduled_at->format('d/m H:i').' WIB · '.($nextMentoring->expert?->name ?? 'Tim Ahli').')';
        }

        $lines[] = '--------------------------------';
        $lines[] = 'Ketik */bot agronex* untuk mengaktifkan Chatbot AI WhatsApp, lalu ketik LAPORAN, SENSOR, BIAYA, atau tanya langsung ke Asisten AI TERRA.';

        return implode("\n", $lines);
    }

    /**
     * Send notification to enabled channels (Email + WhatsApp Fonnte) and log results.
     *
     * @return array{email: ?NotificationLog, whatsapp: ?NotificationLog}
     */
    public function sendToUser(
        User $user,
        string $subject,
        string $message,
        string $eventType = 'general',
        ?string $farmId = null,
        ?string $onlyChannel = null,
    ): array {
        $pref = $this->getOrCreatePreference($user);
        $emailLog = null;
        $waLog = null;

        if (($onlyChannel === null || $onlyChannel === 'email') && $pref->email_enabled && ! empty($user->email)) {
            $emailLog = $this->sendEmail($user, $subject, $message, $eventType, $farmId);
        }

        $waPhone = $pref->whatsapp_number ?: $this->whatsapp->normalizePhone($user->phone);
        if (($onlyChannel === null || $onlyChannel === 'whatsapp') && $pref->whatsapp_enabled && ! empty($waPhone)) {
            $waLog = $this->whatsapp->send($waPhone, "*{$subject}*\n\n{$message}", $eventType, $user, $farmId);
        }

        if ($eventType === 'daily_report') {
            $pref->update(['last_daily_report_sent_at' => now()]);
        }

        return [
            'email' => $emailLog,
            'whatsapp' => $waLog,
        ];
    }

    public function sendEmail(
        User $user,
        string $subject,
        string $message,
        string $eventType,
        ?string $farmId = null,
    ): NotificationLog {
        try {
            Mail::to($user->email)->send(new AgronexNotificationMail(
                title: $subject,
                bodyText: $message,
                recipientName: $user->name,
            ));

            return NotificationLog::query()->create([
                'user_id' => $user->id,
                'farm_id' => $farmId,
                'channel' => 'email',
                'event_type' => $eventType,
                'recipient' => $user->email,
                'subject' => $subject,
                'message' => $message,
                'status' => 'sent',
                'provider_response' => ['mailer' => config('mail.default')],
                'sent_at' => now(),
            ]);
        } catch (Throwable $e) {
            return NotificationLog::query()->create([
                'user_id' => $user->id,
                'farm_id' => $farmId,
                'channel' => 'email',
                'event_type' => $eventType,
                'recipient' => $user->email,
                'subject' => $subject,
                'message' => $message,
                'status' => 'failed',
                'provider_response' => ['error' => $e->getMessage()],
            ]);
        }
    }
}
