<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\NotificationLog;
use App\Services\Notifications\DailyFarmReportService;
use App\Services\Notifications\FonnteWhatsAppService;
use App\Services\Notifications\WhatsAppChatbotService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class NotificationChannelController extends Controller
{
    public function __construct(
        public DailyFarmReportService $reportService,
        public FonnteWhatsAppService $whatsapp,
        public WhatsAppChatbotService $chatbot,
    ) {}

    public function preferences(Request $request): JsonResponse
    {
        $user = $request->user();
        $pref = $this->reportService->getOrCreatePreference($user);
        $logs = NotificationLog::query()
            ->where('user_id', $user->id)
            ->orderByDesc('created_at')
            ->limit(25)
            ->get();

        return response()->json([
            'data' => [
                'preference' => $pref,
                'channels' => [
                    'email_configured' => true,
                    'email_mailer' => (string) config('mail.default'),
                    'whatsapp_fonnte_configured' => $this->whatsapp->isConfigured(),
                    'webhook_url' => rtrim((string) config('app.url'), '/').'/api/webhook/fonnte',
                    'webhook_url_v1' => rtrim((string) config('app.url'), '/').'/api/v1/webhooks/fonnte',
                ],
                'daily_report_preview' => $this->reportService->composeDailyReportText($user),
                'recent_logs' => $logs,
            ],
        ]);
    }

    public function updatePreferences(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email_enabled' => ['required', 'boolean'],
            'whatsapp_enabled' => ['required', 'boolean'],
            'whatsapp_number' => ['nullable', 'string', 'max:30'],
            'daily_report_enabled' => ['required', 'boolean'],
            'daily_report_time' => ['required', 'string', 'regex:/^\d{2}:\d{2}$/'],
            'alert_sensor_enabled' => ['required', 'boolean'],
            'alert_automation_enabled' => ['required', 'boolean'],
            'alert_mentoring_enabled' => ['required', 'boolean'],
            'whatsapp_chatbot_enabled' => ['required', 'boolean'],
        ]);

        $pref = $this->reportService->getOrCreatePreference($request->user());
        $pref->update([
            ...$validated,
            'whatsapp_number' => $this->whatsapp->normalizePhone($validated['whatsapp_number'] ?? null),
        ]);

        return response()->json([
            'message' => 'Pengaturan notifikasi Email & WhatsApp berhasil disimpan.',
            'data' => $pref->fresh(),
        ]);
    }

    public function sendDailyReport(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'channel' => ['nullable', 'string', Rule::in(['all', 'email', 'whatsapp'])],
        ]);

        $user = $request->user();
        $channel = ($validated['channel'] ?? 'all') === 'all' ? null : (string) $validated['channel'];
        $reportText = $this->reportService->composeDailyReportText($user);
        $subject = 'Laporan Harian Kebun APP AGRONEX — '.now()->format('d/m/Y');

        $result = $this->reportService->sendToUser(
            user: $user,
            subject: $subject,
            message: $reportText,
            eventType: 'daily_report',
            onlyChannel: $channel,
        );

        return response()->json([
            'message' => 'Pengiriman Laporan Harian sederhana selesai diproses.',
            'data' => [
                'report_text' => $reportText,
                'email' => $result['email'],
                'whatsapp' => $result['whatsapp'],
            ],
        ]);
    }

    public function sendTest(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'channel' => ['required', 'string', Rule::in(['email', 'whatsapp'])],
            'target_phone' => ['nullable', 'string', 'max:30'],
        ]);

        $user = $request->user();
        $subject = 'Uji Coba Notifikasi APP AGRONEX (Platform TERRA)';
        $body = "Halo {$user->name},\n\n"
            ."Ini adalah pesan uji coba dari *APP AGRONEX (Platform TERRA)*.\n"
            ."Saluran notifikasi {$validated['channel']} Anda telah terhubung untuk menerima Laporan Harian kebun, peringatan penting, dan layanan Asisten WhatsApp.\n\n"
            .'Ketik *MENU* di WhatsApp untuk melihat daftar perintah cepat.';

        if ($validated['channel'] === 'email') {
            $log = $this->reportService->sendEmail($user, $subject, $body, 'test');
        } else {
            $pref = $this->reportService->getOrCreatePreference($user);
            $phone = $validated['target_phone'] ?: $pref->whatsapp_number ?: $user->phone;
            if (empty($phone)) {
                return response()->json([
                    'message' => 'Nomor WhatsApp belum diisi. Masukkan nomor WhatsApp terlebih dahulu.',
                ], 422);
            }
            $log = $this->whatsapp->send((string) $phone, "*{$subject}*\n\n{$body}", 'test', $user);
        }

        return response()->json([
            'message' => $log->status === 'sent'
                ? 'Pesan uji coba berhasil dikirim.'
                : ($log->status === 'skipped_unconfigured'
                    ? 'Pengiriman dilewati karena konfigurasi Fonnte belum diisi di server.'
                    : 'Pengiriman gagal. Periksa log respons provider (mis. Whitelist IP atau koneksi).'),
            'data' => $log,
        ]);
    }

    /**
     * Fonnte Webhook endpoint (must support both GET verification and POST incoming messages).
     */
    public function fonnteWebhook(Request $request): JsonResponse
    {
        $expectedSecret = trim((string) config('services.fonnte.webhook_secret', ''));
        if ($expectedSecret !== '') {
            $provided = (string) ($request->header('X-Webhook-Secret') ?: $request->query('secret', ''));
            if (! hash_equals($expectedSecret, $provided)) {
                return response()->json(['message' => 'Webhook secret tidak valid.'], 403);
            }
        }

        if ($request->isMethod('GET')) {
            return response()->json([
                'status' => 'ok',
                'service' => 'APP AGRONEX (Platform TERRA) Fonnte WhatsApp Chatbot Webhook',
                'methods' => ['GET', 'POST'],
            ]);
        }

        $result = $this->chatbot->handleIncomingWebhook($request->all(), $request);

        return response()->json([
            'status' => 'ok',
            'data' => $result,
        ]);
    }

    /**
     * Authenticated test harness to simulate an incoming WhatsApp Chatbot message and optionally send reply via Fonnte.
     */
    public function simulateWhatsAppBot(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'message' => ['required', 'string', 'max:1000'],
            'sender_phone' => ['nullable', 'string', 'max:30'],
            'deliver_to_whatsapp' => ['nullable', 'boolean'],
        ]);

        $pref = $this->reportService->getOrCreatePreference($request->user());
        $sender = (string) ($validated['sender_phone'] ?: $pref->whatsapp_number ?: $request->user()->phone ?: '6285862319524');
        $deliver = (bool) ($validated['deliver_to_whatsapp'] ?? false);

        $result = $this->chatbot->handleIncomingWebhook(
            payload: [
                'sender' => $sender,
                'message' => $validated['message'],
            ],
            request: $request,
            sendViaFonnte: $deliver,
        );

        return response()->json([
            'message' => $deliver
                ? 'Chatbot WhatsApp memproses pesan dan meneruskan balasan ke Fonnte.'
                : 'Simulasi balasan Chatbot WhatsApp berhasil diproses.',
            'data' => $result,
        ]);
    }
}
