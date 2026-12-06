<?php

namespace App\Services\Notifications;

use App\Models\NotificationLog;
use App\Models\User;
use Illuminate\Support\Facades\Http;
use Throwable;

class FonnteWhatsAppService
{
    public function isConfigured(): bool
    {
        return trim((string) config('services.fonnte.token', '')) !== '';
    }

    public function normalizePhone(?string $phone): ?string
    {
        if ($phone === null) {
            return null;
        }

        $clean = trim($phone);
        if ($clean === '') {
            return null;
        }

        // Strip WhatsApp JID suffix (e.g. 628123:12@s.whatsapp.net -> 628123)
        if (str_contains($clean, '@')) {
            $clean = explode('@', $clean, 2)[0];
        }
        if (str_contains($clean, ':')) {
            $clean = explode(':', $clean, 2)[0];
        }

        $digits = preg_replace('/[^0-9]/', '', $clean) ?? '';
        if ($digits === '') {
            return null;
        }

        if (str_starts_with($digits, '0')) {
            return '62'.substr($digits, 1);
        }

        if (str_starts_with($digits, '8')) {
            return '62'.$digits;
        }

        return $digits;
    }

    public function send(
        string $targetPhone,
        string $message,
        string $eventType = 'general',
        ?User $user = null,
        ?string $farmId = null,
        ?string $inboxId = null,
    ): NotificationLog {
        $rawTarget = trim($targetPhone);
        $isSpecialJid = str_ends_with(strtolower($rawTarget), '@lid')
            || str_ends_with(strtolower($rawTarget), '@g.us');
        $target = $isSpecialJid ? $rawTarget : ($this->normalizePhone($rawTarget) ?? $rawTarget);

        if (! $this->isConfigured()) {
            return NotificationLog::query()->create([
                'user_id' => $user?->id,
                'farm_id' => $farmId,
                'channel' => 'whatsapp',
                'event_type' => $eventType,
                'recipient' => $target,
                'message' => $message,
                'status' => 'skipped_unconfigured',
                'provider_response' => ['reason' => 'FONNTE_TOKEN belum diisi pada konfigurasi server (.env).'],
            ]);
        }

        $formPayload = [
            'target' => $target,
            'message' => $message,
        ];

        if (! $isSpecialJid) {
            $formPayload['countryCode'] = '62';
        }

        $cleanInboxId = $inboxId !== null ? trim($inboxId) : '';
        if ($cleanInboxId !== '' && $cleanInboxId !== '0' && ! in_array(strtolower($cleanInboxId), ['null', 'false', 'none'], true)) {
            $formPayload['inboxid'] = $cleanInboxId;
        }

        try {
            $response = Http::timeout(15)
                ->withHeaders([
                    'Authorization' => (string) config('services.fonnte.token'),
                ])
                ->asForm()
                ->post((string) config('services.fonnte.api_url', 'https://api.fonnte.com/send'), $formPayload);

            $json = $response->json();
            $ok = $response->successful() && (($json['status'] ?? true) !== false);

            return NotificationLog::query()->create([
                'user_id' => $user?->id,
                'farm_id' => $farmId,
                'channel' => 'whatsapp',
                'event_type' => $eventType,
                'recipient' => $target,
                'message' => $message,
                'status' => $ok ? 'sent' : 'failed',
                'provider_response' => is_array($json) ? $json : ['http_status' => $response->status(), 'body' => $response->body()],
                'sent_at' => $ok ? now() : null,
            ]);
        } catch (Throwable $e) {
            return NotificationLog::query()->create([
                'user_id' => $user?->id,
                'farm_id' => $farmId,
                'channel' => 'whatsapp',
                'event_type' => $eventType,
                'recipient' => $target,
                'message' => $message,
                'status' => 'failed',
                'provider_response' => ['error' => $e->getMessage()],
            ]);
        }
    }
}
