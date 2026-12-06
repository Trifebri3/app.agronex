<?php

namespace Tests\Feature\Api\V1;

use App\Mail\AgronexNotificationMail;
use App\Models\AiConversation;
use Database\Seeders\KnowledgeAndAiSeeder;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class NotificationAndWhatsAppBotTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RolePermissionSeeder::class, KnowledgeAndAiSeeder::class]);
    }

    public function test_email_and_whatsapp_fonnte_daily_report_and_preferences(): void
    {
        Mail::fake();
        config([
            'services.fonnte.token' => 'fake-fonnte-test-token',
            'services.fonnte.api_url' => 'https://api.fonnte.com/send',
        ]);

        Http::fake([
            'api.fonnte.com/*' => Http::response(['status' => true, 'detail' => 'success'], 200),
        ]);

        $reg = $this->postJson('/api/v1/auth/register', [
            'name' => 'Petani Notif',
            'email' => 'notif@agronex.id',
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
        ])->assertCreated();

        $token = $reg->json('data.token');
        $orgId = $reg->json('data.organization.id');

        $this->withToken($token)->postJson('/api/v1/farms', [
            'organization_id' => $orgId,
            'name' => 'Kebun Pagi',
        ])->assertCreated();

        // Update preferensi + normalisasi nomor 08 -> 628
        $this->withToken($token)->putJson('/api/v1/notifications/preferences', [
            'email_enabled' => true,
            'whatsapp_enabled' => true,
            'whatsapp_number' => '085862319524',
            'daily_report_enabled' => true,
            'daily_report_time' => '07:00',
            'alert_sensor_enabled' => true,
            'alert_automation_enabled' => true,
            'alert_mentoring_enabled' => true,
            'whatsapp_chatbot_enabled' => true,
        ])->assertOk()
            ->assertJsonPath('data.whatsapp_number', '6285862319524');

        // Kirim Laporan Harian ke Email + WhatsApp Fonnte
        $res = $this->withToken($token)->postJson('/api/v1/notifications/daily-report/send', [
            'channel' => 'all',
        ])->assertOk();

        $this->assertStringContainsString('LAPORAN HARIAN KEBUN', (string) $res->json('data.report_text'));
        $this->assertSame('sent', $res->json('data.email.status'));
        $this->assertSame('sent', $res->json('data.whatsapp.status'));

        Mail::assertSent(AgronexNotificationMail::class, fn ($mail) => $mail->hasTo('notif@agronex.id'));
        $this->assertDatabaseCount('notification_logs', 2);

        // Uji perintah Artisan scheduler laporan harian
        $this->artisan('agronex:send-daily-reports', ['--force' => true])
            ->assertSuccessful();
    }

    public function test_fonnte_webhook_supports_get_verification_and_whatsapp_chatbot_replies(): void
    {
        config([
            'services.fonnte.token' => 'fake-fonnte-test-token',
            'services.fonnte.api_url' => 'https://api.fonnte.com/send',
            'services.gemini.api_key' => 'fake-gemini-key',
        ]);

        Http::fake([
            'api.fonnte.com/*' => Http::response(['status' => true, 'detail' => 'sent'], 200),
            'generativelanguage.googleapis.com/*' => Http::response([
                'candidates' => [['content' => ['parts' => [['text' => 'Untuk cabai, jaga kelembapan tanah 45-65% dan hindari genangan air.']]]]],
                'usageMetadata' => ['promptTokenCount' => 100, 'candidatesTokenCount' => 30],
            ], 200),
        ]);

        // 1. Verifikasi GET Webhook Fonnte (wajib didukung Fonnte)
        $this->getJson('/api/webhook/fonnte')
            ->assertOk()
            ->assertJsonPath('status', 'ok');

        // 2. Daftarkan pengguna & nomor WA
        $reg = $this->postJson('/api/v1/auth/register', [
            'name' => 'Petani WA Bot',
            'email' => 'wabot@agronex.id',
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
            'phone' => '085862319524',
        ])->assertCreated();

        $token = $reg->json('data.token');
        $orgId = $reg->json('data.organization.id');
        $this->withToken($token)->postJson('/api/v1/farms', [
            'organization_id' => $orgId,
            'name' => 'Kebun WA',
        ])->assertCreated();

        // 3. Chat biasa SEBELUM mengetik `/bot agronex` diabaikan (bot tidak mengganggu chat pribadi)
        $this->postJson('/api/webhook/fonnte', [
            'sender' => '6285862319524',
            'message' => 'Halo pak lagi di mana?',
        ])->assertOk()
            ->assertJsonPath('data.delivery_status', 'ignored_not_activated')
            ->assertJsonPath('data.reply', '');

        // 4. Aktivasi wajib dengan `/bot agronex`
        $actRes = $this->postJson('/api/webhook/fonnte', [
            'sender' => '6285862319524',
            'message' => '/bot agronex',
        ])->assertOk();

        $this->assertSame('sent', $actRes->json('data.delivery_status'));
        $this->assertStringContainsString('AKTIF', (string) $actRes->json('data.reply'));

        // 5. Setelah aktif, perintah cepat LAPORAN langsung dijawab
        $lapRes = $this->postJson('/api/webhook/fonnte', [
            'sender' => '6285862319524',
            'message' => 'LAPORAN',
            'name' => 'Petani WA Bot',
        ])->assertOk();

        $this->assertSame('sent', $lapRes->json('data.delivery_status'));
        $this->assertStringContainsString('LAPORAN HARIAN KEBUN', (string) $lapRes->json('data.reply'));

        // 6. Pertanyaan bebas agronomi -> dijawab AI TERRA & dikirim balik via Fonnte
        $aiRes = $this->postJson('/api/webhook/fonnte', [
            'sender' => '6285862319524',
            'message' => 'Berapa kelembapan tanah yang baik untuk cabai?',
        ])->assertOk();

        $this->assertSame('sent', $aiRes->json('data.delivery_status'));
        $this->assertStringContainsString('45-65%', (string) $aiRes->json('data.reply'));

        // 7. `/stop` mematikan sesi bot kembali
        $this->postJson('/api/webhook/fonnte', [
            'sender' => '6285862319524',
            'message' => '/stop',
        ])->assertOk()->assertJsonPath('data.delivery_status', 'sent');

        $this->postJson('/api/webhook/fonnte', [
            'sender' => '6285862319524',
            'message' => 'Halo lagi pak',
        ])->assertOk()->assertJsonPath('data.delivery_status', 'ignored_not_activated');
    }

    public function test_fonnte_webhook_parses_raw_json_without_json_header_and_handles_jid_groups_dedup_memory_and_formatting(): void
    {
        config([
            'services.fonnte.token' => 'fake-fonnte-test-token',
            'services.fonnte.api_url' => 'https://api.fonnte.com/send',
            'services.gemini.api_key' => 'fake-gemini-key',
        ]);

        Http::fake([
            'api.fonnte.com/*' => Http::response(['status' => true, 'detail' => 'sent'], 200),
            'generativelanguage.googleapis.com/*' => Http::response([
                'candidates' => [[
                    'content' => [
                        'parts' => [[
                            'text' => "### Kondisi Cabai\n* **Kelembapan Tanah:** 49.6%\n---\nSiram **pagi hari** sebelum jam 08.00.",
                        ]],
                    ],
                ]],
                'usageMetadata' => ['promptTokenCount' => 80, 'candidatesTokenCount' => 30],
            ], 200),
        ]);

        $reg = $this->postJson('/api/v1/auth/register', [
            'name' => 'Petani Fonnte Raw',
            'email' => 'rawbot@agronex.id',
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
            'phone' => '085862319525',
        ])->assertCreated();

        $token = $reg->json('data.token');
        $orgId = $reg->json('data.organization.id');
        $this->withToken($token)->postJson('/api/v1/farms', [
            'organization_id' => $orgId,
            'name' => 'Kebun Raw',
        ])->assertCreated();

        // 1. Raw JSON payload dikirim TANPA Content-Type: application/json (seperti perilaku webhook Fonnte asli)
        //    + JID multi-device (:12@s.whatsapp.net) tetap dinormalisasi ke 6285862319525
        $rawActivation = $this->call(
            method: 'POST',
            uri: '/api/webhook/fonnte',
            server: ['CONTENT_TYPE' => 'text/plain'],
            content: json_encode([
                'device' => '628111111111',
                'sender' => '6285862319525:12@s.whatsapp.net',
                'message' => '/bot agronex',
                'inboxid' => 'inbox_001',
            ], JSON_THROW_ON_ERROR),
        )->assertOk();

        $this->assertSame('6285862319525', $rawActivation->json('data.sender'));
        $this->assertSame('rawbot@agronex.id', $rawActivation->json('data.matched_user'));
        $this->assertSame('sent', $rawActivation->json('data.delivery_status'));

        // 2. Retry webhook dengan inboxid sama diabaikan agar tidak membalas ganda
        $this->postJson('/api/webhook/fonnte', [
            'device' => '628111111111',
            'sender' => '6285862319525',
            'message' => '/bot agronex',
            'inboxid' => 'inbox_001',
        ])->assertOk()->assertJsonPath('data.delivery_status', 'ignored_duplicate');

        // 3. Pesan dari grup Fonnte (ditandai field `member`) harus diabaikan
        $this->postJson('/api/webhook/fonnte', [
            'device' => '628111111111',
            'sender' => '120363000000123456',
            'member' => '6285862319525@s.whatsapp.net',
            'message' => '/bot agronex',
        ])->assertOk()->assertJsonPath('data.delivery_status', 'ignored_group');

        // 4. Pertanyaan AI pertama -> Markdown dibersihkan menjadi format WhatsApp native
        $ai1 = $this->postJson('/api/webhook/fonnte', [
            'sender' => '6285862319525',
            'message' => 'Bagaimana kondisi cabai saya?',
            'inboxid' => 'inbox_002',
        ])->assertOk();

        $replyText = (string) $ai1->json('data.reply');
        $this->assertStringContainsString('*Kondisi Cabai*', $replyText);
        $this->assertStringContainsString('• *Kelembapan Tanah:* 49.6%', $replyText);
        $this->assertStringContainsString('Siram *pagi hari*', $replyText);
        $this->assertStringNotContainsString('###', $replyText);
        $this->assertStringNotContainsString('**', $replyText);

        // 5. Pertanyaan AI kedua dalam sesi yang sama menggunakan percakapan (memori) yang sama
        $this->postJson('/api/webhook/fonnte', [
            'sender' => '6285862319525',
            'message' => 'Berapa menit penyiramannya?',
            'inboxid' => 'inbox_003',
        ])->assertOk()->assertJsonPath('data.delivery_status', 'sent');

        $this->assertSame(1, AiConversation::query()->count());
        $this->assertSame(4, AiConversation::query()->firstOrFail()->messages()->count());
    }

    public function test_whatsapp_chatbot_handles_gemini_connection_exception_gracefully(): void
    {
        config([
            'services.fonnte.token' => 'fake-fonnte-test-token',
            'services.fonnte.api_url' => 'https://api.fonnte.com/send',
            'services.gemini.api_key' => 'fake-gemini-key',
        ]);

        Http::fake([
            'api.fonnte.com/*' => Http::response(['status' => true, 'detail' => 'sent'], 200),
            'generativelanguage.googleapis.com/*' => static function (): never {
                throw new ConnectionException('Connection timed out');
            },
        ]);

        $this->postJson('/api/v1/auth/register', [
            'name' => 'Petani Timeout',
            'email' => 'timeout@agronex.id',
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
            'phone' => '085862319526',
        ])->assertCreated();

        $this->postJson('/api/webhook/fonnte', [
            'sender' => '6285862319526',
            'message' => '/bot agronex',
        ])->assertOk()->assertJsonPath('data.delivery_status', 'sent');

        $res = $this->postJson('/api/webhook/fonnte', [
            'sender' => '6285862319526',
            'message' => 'Kenapa daun tomat menguning?',
        ])->assertOk();

        $this->assertSame('sent', $res->json('data.delivery_status'));
        $this->assertStringContainsString('LAPORAN', (string) $res->json('data.reply'));
    }

    public function test_public_unregistered_users_with_bot_command_lid_and_same_member_are_served_openly(): void
    {
        config([
            'services.fonnte.token' => 'fake-fonnte-test-token',
            'services.fonnte.api_url' => 'https://api.fonnte.com/send',
            'services.gemini.api_key' => 'fake-gemini-key',
        ]);

        Http::fake([
            'api.fonnte.com/*' => Http::response(['status' => true, 'detail' => 'sent'], 200),
        ]);

        // 1. Pengguna publik tak terdaftar kirim `bot agronex` (tanpa slash) + `member` sama dengan `sender` (chat pribadi)
        $res = $this->postJson('/api/webhook/fonnte', [
            'device' => '628111111111',
            'sender' => '6289999888877',
            'member' => '6289999888877@s.whatsapp.net',
            'message' => 'bot agronex',
            'inboxid' => 'inbox_pub_1',
        ])->assertOk();

        $this->assertSame('sent', $res->json('data.delivery_status'));
        $this->assertTrue((bool) $res->json('data.is_demo_fallback'));

        // 2. Pengirim memakai WhatsApp @lid JID tetap diteruskan utuh ke Fonnte beserta inboxid
        $lidRes = $this->postJson('/api/webhook/fonnte', [
            'device' => '628111111111',
            'sender' => '183920192837412@lid',
            'message' => '/bot agronex',
            'inboxid' => 'inbox_lid_1',
        ])->assertOk();

        $this->assertSame('sent', $lidRes->json('data.delivery_status'));

        Http::assertSent(static function ($request): bool {
            return str_contains($request->url(), 'api.fonnte.com/send')
                && ($request['target'] ?? null) === '183920192837412@lid'
                && ($request['inboxid'] ?? null) === 'inbox_lid_1';
        });

        // 3. Saat fitur Inbox Fonnte = Off, Fonnte mengirim inboxid = 0 pada SEMUA pesan — tidak boleh terkunci sebagai duplicate!
        $this->postJson('/api/webhook/fonnte', [
            'device' => '628111111111',
            'sender' => '6281111222233',
            'message' => '/bot agronex',
            'inboxid' => 0,
        ])->assertOk()->assertJsonPath('data.delivery_status', 'sent');

        $this->postJson('/api/webhook/fonnte', [
            'device' => '628111111111',
            'sender' => '6281111222233',
            'message' => 'SENSOR',
            'inboxid' => 0,
        ])->assertOk()->assertJsonPath('data.delivery_status', 'sent');

        $this->postJson('/api/webhook/fonnte', [
            'device' => '628111111111',
            'sender' => '6281111222244',
            'message' => '/bot agronex',
            'inboxid' => 0,
        ])->assertOk()->assertJsonPath('data.delivery_status', 'sent');
    }
}
