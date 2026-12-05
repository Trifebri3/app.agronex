<?php

namespace App\Services\Notifications;

use App\Models\Device;
use App\Models\Farm;
use App\Models\FarmTransaction;
use App\Models\NotificationPreference;
use App\Models\SensorMeasurement;
use App\Models\User;
use App\Services\AI\TerraIntelligenceService;
use App\Services\IAM\RbacService;
use Illuminate\Http\Request;
use RuntimeException;

class WhatsAppChatbotService
{
    public function __construct(
        public FonnteWhatsAppService $whatsapp,
        public DailyFarmReportService $reportService,
        public TerraIntelligenceService $intelligence,
        public RbacService $rbac,
    ) {}

    /**
     * Process an incoming WhatsApp message delivered via Fonnte Webhook.
     *
     * @param  array<string, mixed>  $payload
     * @return array{sender: string, matched_user: ?string, is_demo_fallback: bool, reply: string, delivery_status: string}
     */
    public function handleIncomingWebhook(array $payload, Request $request, bool $sendViaFonnte = true): array
    {
        $rawSender = (string) ($payload['sender'] ?? $payload['pengirim'] ?? $payload['from'] ?? '');
        $rawDevice = (string) ($payload['device'] ?? '');
        $message = trim((string) ($payload['message'] ?? $payload['pesan'] ?? $payload['text'] ?? ''));
        $isGroup = filter_var($payload['isgroup'] ?? false, FILTER_VALIDATE_BOOLEAN) || str_ends_with($rawSender, '@g.us');

        $sender = $this->whatsapp->normalizePhone($rawSender) ?? $rawSender;
        $device = $this->whatsapp->normalizePhone($rawDevice) ?? $rawDevice;

        if ($sender === '' || $message === '' || $isGroup || ($device !== '' && $sender === $device)) {
            return [
                'sender' => $sender,
                'matched_user' => null,
                'is_demo_fallback' => false,
                'reply' => '',
                'delivery_status' => $isGroup ? 'ignored_group' : 'ignored_empty_or_self',
            ];
        }

        $matchedUser = $this->findUserByWhatsApp($sender);
        $isDemoFallback = false;

        if ($matchedUser !== null) {
            $pref = $this->reportService->getOrCreatePreference($matchedUser);
            if (! $pref->whatsapp_chatbot_enabled) {
                return [
                    'sender' => $sender,
                    'matched_user' => $matchedUser->email,
                    'is_demo_fallback' => false,
                    'reply' => '',
                    'delivery_status' => 'disabled_by_user',
                ];
            }
            $contextUser = $matchedUser;
        } else {
            // Fallback ke akun showcase publik agar siapapun yang chat WA tetap langsung dilayani aktif
            $contextUser = User::query()
                ->whereIn('email', ['dummy1@agronex.id', 'demo@agronex.id'])
                ->orderByRaw("CASE WHEN email = 'dummy1@agronex.id' THEN 0 ELSE 1 END")
                ->first();
            $isDemoFallback = true;
        }

        if ($contextUser === null) {
            $reply = "Halo! Selamat datang di *Asisten WhatsApp APP AGRONEX (Platform TERRA)*.\n"
                .'Hubungkan nomor WhatsApp Anda di menu *Pengaturan* aplikasi untuk mulai memantau kebun.';
        } else {
            $reply = $this->buildReplyForUser($contextUser, $message, $request, $isDemoFallback);
        }

        $deliveryStatus = 'simulated_only';
        if ($sendViaFonnte) {
            $log = $this->whatsapp->send($sender, $reply, 'whatsapp_bot_reply', $matchedUser);
            $deliveryStatus = $log->status;
        }

        return [
            'sender' => $sender,
            'matched_user' => $matchedUser?->email,
            'is_demo_fallback' => $isDemoFallback,
            'reply' => $reply,
            'delivery_status' => $deliveryStatus,
        ];
    }

    protected function buildReplyForUser(User $user, string $message, Request $request, bool $isDemoFallback = false): string
    {
        $upper = strtoupper(trim($message));
        $demoFooter = $isDemoFallback
            ? "\n\n_Catatan: Menampilkan data demo Kebun Lembang. Daftarkan nomor WA Anda di menu Pengaturan APP AGRONEX untuk data kebun pribadi._"
            : '';

        if (in_array($upper, ['MENU', 'HELP', 'BANTUAN', 'HALO', 'HI', 'P', 'START'], true)) {
            $greeting = $isDemoFallback ? 'Halo Sahabat Tani!' : "Halo {$user->name}!";

            return "*Asisten WhatsApp APP AGRONEX (Platform TERRA)*\n"
                ."{$greeting} Ketik perintah cepat berikut:\n\n"
                ."1. *LAPORAN* — Terima Laporan Harian kebun sekarang\n"
                ."2. *SENSOR* — Cek data sensor IoT & status perangkat terbaru\n"
                ."3. *BIAYA* — Cek ringkasan belanja pupuk, buruh & laba bulan ini\n"
                .'4. Atau langsung ketik *pertanyaan budidaya, hama, pupuk, atau irigasi* untuk dijawab Asisten AI TERRA.'
                .$demoFooter;
        }

        if (in_array($upper, ['LAPORAN', 'STATUS', 'REPORT'], true)) {
            return $this->reportService->composeDailyReportText($user).$demoFooter;
        }

        if (in_array($upper, ['SENSOR', 'IOT'], true)) {
            return $this->composeSensorSnapshot($user).$demoFooter;
        }

        if (in_array($upper, ['BIAYA', 'KEUANGAN', 'KAS'], true)) {
            return $this->composeFinanceSnapshot($user).$demoFooter;
        }

        // Free-form agronomy question -> TerraIntelligenceService AI Chat with live farm context
        $farmIds = $this->rbac->accessibleFarmIds($user);
        $primaryFarm = Farm::query()->whereIn('id', $farmIds)->orderBy('name')->first();
        $primaryCycle = $primaryFarm?->cropCycles()->where('status', 'active')->first();

        try {
            $result = $this->intelligence->chat($user, $primaryFarm, $primaryCycle, [
                'message' => $message,
                'mode' => $primaryFarm?->farming_mode->value ?? 'precision',
            ], $request);

            return "*Asisten AI TERRA*\n\n".$result['reply']->content.$demoFooter;
        } catch (RuntimeException) {
            return "Halo, layanan Asisten AI Sistem Online sedang tidak aktif saat ini.\n\n"
                .'Anda tetap dapat mengetik *LAPORAN*, *SENSOR*, atau *BIAYA* untuk melihat data kebun terbaru secara langsung.'
                .$demoFooter;
        }
    }

    protected function composeSensorSnapshot(User $user): string
    {
        $farmIds = $this->rbac->accessibleFarmIds($user);
        $devices = Device::query()->whereIn('farm_id', $farmIds)->get();
        $latest = SensorMeasurement::query()
            ->whereIn('farm_id', $farmIds)
            ->with(['parameter:id,name,unit', 'device:id,device_name'])
            ->orderByDesc('measured_at')
            ->limit(40)
            ->get()
            ->unique('parameter_id')
            ->take(8);

        $lines = [
            '*MONITORING SENSOR TERBARU — AGRONEX*',
            'Perangkat Aktif: '.$devices->where('status', 'online')->count().'/'.$devices->count().' online',
            '--------------------------------',
        ];

        if ($latest->isEmpty()) {
            $lines[] = 'Belum ada pembacaan sensor IoT pada lahan Anda.';
        } else {
            foreach ($latest as $m) {
                $lines[] = "- {$m->parameter->name}: *{$m->measured_value} {$m->unit}* ({$m->device->device_name})";
            }
        }

        return implode("\n", $lines);
    }

    protected function composeFinanceSnapshot(User $user): string
    {
        $farmIds = $this->rbac->accessibleFarmIds($user);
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

        return "*RINGKASAN KEUANGAN BULAN INI — AGRONEX*\n"
            .'Periode: '.now()->translatedFormat('F Y')."\n"
            ."--------------------------------\n"
            .'Total Biaya (Pupuk, Buruh, dll): Rp '.number_format($expense, 0, ',', '.')."\n"
            .'Total Pemasukan Panen: Rp '.number_format($income, 0, ',', '.')."\n"
            .'Laba / Selisih Bersih: *Rp '.number_format($net, 0, ',', '.').'*';
    }

    protected function findUserByWhatsApp(string $normalizedPhone): ?User
    {
        $localZero = str_starts_with($normalizedPhone, '62') ? '0'.substr($normalizedPhone, 2) : $normalizedPhone;
        $plus62 = '+'.$normalizedPhone;

        $pref = NotificationPreference::query()
            ->whereIn('whatsapp_number', [$normalizedPhone, $localZero, $plus62])
            ->with('user')
            ->first();

        if ($pref?->user !== null) {
            return $pref->user;
        }

        return User::query()
            ->whereIn('phone', [$normalizedPhone, $localZero, $plus62])
            ->first();
    }
}
