<?php

namespace App\Services\Notifications;

use App\Models\AiConversation;
use App\Models\Device;
use App\Models\Farm;
use App\Models\FarmTransaction;
use App\Models\NotificationPreference;
use App\Models\SensorMeasurement;
use App\Models\User;
use App\Services\AI\TerraIntelligenceService;
use App\Services\IAM\RbacService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Throwable;

class WhatsAppChatbotService
{
    public const SESSION_TTL_MINUTES = 30;

    public const MAX_WHATSAPP_REPLY_CHARS = 3500;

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
        $rawSender = trim((string) ($payload['sender'] ?? $payload['pengirim'] ?? $payload['from'] ?? ''));
        $rawDevice = trim((string) ($payload['device'] ?? ''));
        $rawMember = trim((string) ($payload['member'] ?? ''));
        $message = trim((string) ($payload['message'] ?? $payload['pesan'] ?? $payload['text'] ?? ''));

        $isSpecialJid = str_ends_with(strtolower($rawSender), '@lid')
            || str_ends_with(strtolower($rawSender), '@g.us');
        $sender = $this->whatsapp->normalizePhone($rawSender) ?? $rawSender;
        $replyTarget = $isSpecialJid ? $rawSender : $sender;
        $device = $this->whatsapp->normalizePhone($rawDevice) ?? $rawDevice;

        // Bedakan grup secara akurat: abaikan nilai kosong/'null'/'false'/'0' atau member yang sama dengan sender pada chat pribadi
        $normalizedMember = $this->whatsapp->normalizePhone($rawMember);
        $hasDistinctGroupMember = $rawMember !== ''
            && ! in_array(strtolower($rawMember), ['null', 'false', '0', 'none', '-'], true)
            && ($normalizedMember === null || $normalizedMember !== $sender);

        $isGroup = filter_var($payload['isgroup'] ?? false, FILTER_VALIDATE_BOOLEAN)
            || str_ends_with(strtolower($rawSender), '@g.us')
            || $hasDistinctGroupMember;

        if ($sender === '' || $message === '' || $isGroup || ($device !== '' && $sender === $device)) {
            return [
                'sender' => $sender,
                'matched_user' => null,
                'is_demo_fallback' => false,
                'reply' => '',
                'delivery_status' => $isGroup ? 'ignored_group' : 'ignored_empty_or_self',
            ];
        }

        // Deduplikasi retry webhook berdasarkan inboxid valid (abaikan 0/kosong saat fitur Inbox Fonnte = Off)
        $rawInboxId = trim((string) ($payload['inboxid'] ?? $payload['inbox_id'] ?? ''));
        $inboxId = ($rawInboxId !== '' && $rawInboxId !== '0' && ! in_array(strtolower($rawInboxId), ['null', 'false', 'none'], true))
            ? $rawInboxId
            : '';

        if ($inboxId !== '') {
            if (! Cache::add("wa_bot_inbox:{$replyTarget}:{$inboxId}", true, now()->addMinutes(5))) {
                return [
                    'sender' => $sender,
                    'matched_user' => null,
                    'is_demo_fallback' => false,
                    'reply' => '',
                    'delivery_status' => 'ignored_duplicate',
                ];
            }
        }

        $sessionKey = "wa_bot_session:{$replyTarget}";
        $sessionData = Cache::get($sessionKey);
        $hasActiveSession = $sessionData === true || (is_array($sessionData) && ($sessionData['active'] ?? false) === true);
        $activeConversationId = is_array($sessionData) && is_string($sessionData['conversation_id'] ?? null)
            ? $sessionData['conversation_id']
            : null;

        $lower = strtolower($message);

        // 1. Perintah keluar / matikan sesi bot
        if (in_array($lower, ['/stop', '/bot stop', '/bot off', '/keluar', '/selesai', 'stop bot'], true)) {
            if (! $hasActiveSession) {
                return [
                    'sender' => $sender,
                    'matched_user' => null,
                    'is_demo_fallback' => false,
                    'reply' => '',
                    'delivery_status' => 'ignored_not_activated',
                ];
            }

            Cache::forget($sessionKey);
            $bye = "Sesi *Asisten AI APP AGRONEX* telah dihentikan.\nChat biasa Anda tidak akan dibalas otomatis oleh bot.\n\nKetik */bot agronex* kapan saja untuk mengaktifkan kembali.";
            $status = $sendViaFonnte
                ? $this->whatsapp->send($replyTarget, $bye, 'whatsapp_bot_reply', null, null, $inboxId !== '' ? $inboxId : null)->status
                : 'simulated_only';

            return [
                'sender' => $sender,
                'matched_user' => null,
                'is_demo_fallback' => false,
                'reply' => $bye,
                'delivery_status' => $status,
            ];
        }

        // 2. Aktivasi terbuka untuk siapa saja (publik maupun terdaftar) via `/bot agronex`, `bot agronex`, `/agronex`, dll.
        $isActivationCommand = (bool) preg_match('/^(?:[\/!]?bot[\s_]*agronex|[\/!]agronex)(?:\s+(.*))?$/is', $message, $matches);

        if (! $isActivationCommand && ! $hasActiveSession) {
            return [
                'sender' => $sender,
                'matched_user' => null,
                'is_demo_fallback' => false,
                'reply' => '',
                'delivery_status' => 'ignored_not_activated',
            ];
        }

        // Aktifkan / perpanjang sesi bot selama 30 menit ke depan
        Cache::put($sessionKey, [
            'active' => true,
            'conversation_id' => $activeConversationId,
        ], now()->addMinutes(self::SESSION_TTL_MINUTES));

        // Jika pengguna hanya mengetik `/bot agronex` tanpa pesan lanjutan, tampilkan sambutan & menu
        $effectiveMessage = $isActivationCommand ? trim((string) ($matches[1] ?? '')) : $message;
        if ($isActivationCommand && $effectiveMessage === '') {
            $effectiveMessage = 'MENU';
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
            // Fallback terbuka ke akun showcase publik agar SIAPA SAJA (publik) yang pakai command langsung dilayani
            $contextUser = User::query()
                ->whereIn('email', ['dummy1@agronex.id', 'demo@agronex.id'])
                ->orderByRaw("CASE WHEN email = 'dummy1@agronex.id' THEN 0 ELSE 1 END")
                ->first();
            $isDemoFallback = true;
        }

        if ($contextUser === null) {
            $reply = "Halo! *Asisten AI APP AGRONEX (Platform TERRA)* sudah AKTIF.\n"
                .'Hubungkan nomor WhatsApp Anda di menu *Pengaturan* aplikasi untuk mulai memantau kebun.';
        } else {
            $reply = $this->buildReplyForUser(
                user: $contextUser,
                message: $effectiveMessage,
                request: $request,
                sessionKey: $sessionKey,
                activeConversationId: $activeConversationId,
                isDemoFallback: $isDemoFallback,
                justActivated: $isActivationCommand,
            );
        }

        $deliveryStatus = 'simulated_only';
        if ($sendViaFonnte) {
            $log = $this->whatsapp->send(
                targetPhone: $replyTarget,
                message: $reply,
                eventType: 'whatsapp_bot_reply',
                user: $matchedUser,
                inboxId: $inboxId !== '' ? $inboxId : null,
            );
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

    protected function buildReplyForUser(
        User $user,
        string $message,
        Request $request,
        string $sessionKey,
        ?string $activeConversationId = null,
        bool $isDemoFallback = false,
        bool $justActivated = false,
    ): string {
        $upper = strtoupper(trim($message));
        $demoFooter = $isDemoFallback
            ? "\n\n_Catatan: Menampilkan data demo Kebun Lembang. Daftarkan nomor WA Anda di menu Pengaturan APP AGRONEX untuk data kebun pribadi._"
            : '';

        if (in_array($upper, ['MENU', 'HELP', 'BANTUAN', 'HALO', 'HI', 'P', 'START'], true)) {
            $greeting = $isDemoFallback ? 'Halo Sahabat Tani!' : "Halo {$user->name}!";
            $statusHeader = $justActivated
                ? "*Chatbot AI APP AGRONEX AKTIF (Sesi 30 Menit)*\n"
                : "*Asisten WhatsApp APP AGRONEX (Platform TERRA)*\n";

            return $statusHeader
                ."{$greeting} Silakan ketik perintah cepat berikut:\n\n"
                ."1. *LAPORAN* — Terima Laporan Harian kebun sekarang\n"
                ."2. *SENSOR* — Cek data sensor IoT & status perangkat terbaru\n"
                ."3. *BIAYA* — Cek ringkasan belanja pupuk, buruh & laba bulan ini\n"
                ."4. Atau langsung ketik *pertanyaan budidaya, hama, pupuk, atau irigasi* untuk dijawab Asisten AI TERRA.\n\n"
                .'Ketik */stop* kapan saja untuk mematikan sesi chatbot.'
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

        // Free-form agronomy question -> TerraIntelligenceService AI Chat with live farm context & session memory
        $farmIds = $this->rbac->accessibleFarmIds($user);
        $primaryFarm = Farm::query()->whereIn('id', $farmIds)->orderBy('name')->first();
        $primaryCycle = $primaryFarm?->cropCycles()->where('status', 'active')->first();

        $validConversationId = null;
        if ($activeConversationId !== null) {
            $exists = AiConversation::query()
                ->where('id', $activeConversationId)
                ->where('user_id', $user->id)
                ->exists();
            if ($exists) {
                $validConversationId = $activeConversationId;
            }
        }

        try {
            $chatPayload = [
                'message' => $message,
                'mode' => $primaryFarm?->farming_mode->value ?? 'precision',
                'channel' => 'whatsapp',
            ];
            if ($validConversationId !== null) {
                $chatPayload['conversation_id'] = $validConversationId;
            }

            $result = $this->intelligence->chat($user, $primaryFarm, $primaryCycle, $chatPayload, $request);

            // Simpan ID percakapan agar bot mengingat konteks lanjutan selama sesi 30 menit
            if (! empty($result['conversation']?->id)) {
                Cache::put($sessionKey, [
                    'active' => true,
                    'conversation_id' => $result['conversation']->id,
                ], now()->addMinutes(self::SESSION_TTL_MINUTES));
            }

            $formattedReply = $this->formatForWhatsApp((string) $result['reply']->content);

            return "*Asisten AI TERRA*\n\n".$formattedReply.$demoFooter;
        } catch (Throwable $e) {
            Log::warning('WhatsApp AI chatbot reply failed', [
                'user_id' => $user->id,
                'error' => $e->getMessage(),
                'exception' => $e::class,
            ]);

            return "Halo, layanan Asisten AI Sistem Online sedang mengalami kendala koneksi saat ini.\n\n"
                .'Anda tetap dapat mengetik *LAPORAN*, *SENSOR*, atau *BIAYA* untuk melihat data kebun terbaru secara langsung, atau coba kirim ulang pertanyaan beberapa saat lagi.'
                .$demoFooter;
        }
    }

    /**
     * Convert Markdown output from LLM into clean native WhatsApp formatting (*bold*, _italic_, bullet •).
     */
    public function formatForWhatsApp(string $text): string
    {
        $clean = str_replace(["\r\n", "\r"], "\n", trim($text));

        // Remove horizontal rules (---, ***, ___)
        $clean = preg_replace('/^\s*[-*_]{3,}\s*$/m', '', $clean) ?? $clean;

        // Convert Markdown headings (### Heading) to WhatsApp bold (*Heading*)
        $clean = preg_replace_callback('/^#{1,6}\s+(.+)$/m', static function (array $m): string {
            $heading = trim(str_replace('**', '', $m[1]));

            return "*{$heading}*";
        }, $clean) ?? $clean;

        // Convert Markdown bullet lists (* item or - item) to WhatsApp-safe bullet "• item"
        $clean = preg_replace('/^(\s*)[*-]\s+/m', '$1• ', $clean) ?? $clean;

        // Convert Markdown bold (**text** or __text__) to WhatsApp bold (*text*)
        $clean = preg_replace('/\*\*(.+?)\*\*/s', '*$1*', $clean) ?? $clean;
        $clean = preg_replace('/__(.+?)__/s', '*$1*', $clean) ?? $clean;

        // Convert Markdown links [Label](https://...) to "Label (https://...)"
        $clean = preg_replace('/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/', '$1 ($2)', $clean) ?? $clean;

        // Collapse excessive blank lines
        $clean = preg_replace("/\n{3,}/", "\n\n", $clean) ?? $clean;
        $clean = trim($clean);

        if (mb_strlen($clean) > self::MAX_WHATSAPP_REPLY_CHARS) {
            $clean = rtrim(mb_substr($clean, 0, self::MAX_WHATSAPP_REPLY_CHARS - 60))
                ."...\n\n_(Ringkasan dipotong agar pas di WhatsApp. Tanya lebih spesifik untuk detail lanjutan.)_";
        }

        return $clean;
    }

    protected function composeSensorSnapshot(User $user): string
    {
        $farmIds = $this->rbac->accessibleFarmIds($user);
        $devices = Device::query()->whereIn('farm_id', $farmIds)->get();
        $latest = SensorMeasurement::query()
            ->whereIn('farm_id', $farmIds)
            ->with(['parameter:id,name,unit', 'device:id,device_name'])
            ->orderByDesc('measured_at')
            ->limit(80)
            ->get()
            ->unique('parameter_id')
            ->take(15);

        $lines = [
            '*MONITORING SENSOR TERBARU — AGRONEX*',
            'Perangkat Aktif: '.$devices->where('status', 'online')->count().'/'.$devices->count().' online',
            '--------------------------------',
        ];

        if ($latest->isEmpty()) {
            $lines[] = 'Belum ada pembacaan sensor IoT pada lahan Anda.';
        } else {
            foreach ($latest as $m) {
                $paramName = $m->parameter?->name ?? 'Sensor';
                $deviceName = $m->device?->device_name ?? 'Perangkat IoT';
                $lines[] = "• {$paramName}: *{$m->measured_value} {$m->unit}* ({$deviceName})";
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
