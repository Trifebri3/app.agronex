<?php

namespace Tests\Feature\Api\V1;

use App\Models\Crop;
use Database\Seeders\CropCatalogSeeder;
use Database\Seeders\IoTCatalogSeeder;
use Database\Seeders\KnowledgeAndAiSeeder;
use Database\Seeders\RolePermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class AiAndAcreTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([
            RolePermissionSeeder::class,
            CropCatalogSeeder::class,
            IoTCatalogSeeder::class,
            KnowledgeAndAiSeeder::class,
        ]);
    }

    public function test_ai_endpoints_report_unconfigured_provider_honestly_without_fake_answers(): void
    {
        config(['services.gemini.api_key' => '']);

        $reg = $this->postJson('/api/v1/auth/register', [
            'name' => 'Petani Jujur',
            'email' => 'jujur@agronex.id',
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
        ])->assertCreated();

        $token = $reg->json('data.token');
        $orgId = $reg->json('data.organization.id');
        $farmId = $this->withToken($token)->postJson('/api/v1/farms', [
            'organization_id' => $orgId,
            'name' => 'Kebun Uji',
        ])->assertCreated()->json('data.id');

        $this->withToken($token)->getJson('/api/v1/ai/status')
            ->assertOk()
            ->assertJsonPath('data.active_provider', 'GEMINI')
            ->assertJsonPath('data.configured', false);

        $this->withToken($token)->postJson('/api/v1/ai/chat', [
            'message' => 'Kapan waktu siram cabai?',
            'farm_id' => $farmId,
        ])->assertStatus(503)
            ->assertJsonPath('code', 'provider_unconfigured');

        $this->withToken($token)->postJson('/api/v1/ai/recommendations', [
            'farm_id' => $farmId,
            'mode' => 'regen',
        ])->assertStatus(503)
            ->assertJsonPath('code', 'provider_unconfigured');
    }

    public function test_chatbot_camera_diagnosis_knowledge_and_acre_recommendation_pipeline(): void
    {
        Storage::fake('public');
        config([
            'services.gemini.api_key' => 'fake-test-gemini-key',
            'services.gemini.model' => 'gemini-3.5-flash-lite',
        ]);

        $reg = $this->postJson('/api/v1/auth/register', [
            'name' => 'Agronomis TERRA',
            'email' => 'terra@agronex.id',
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
        ])->assertCreated();

        $token = $reg->json('data.token');
        $orgId = $reg->json('data.organization.id');

        $farmId = $this->withToken($token)->postJson('/api/v1/farms', [
            'organization_id' => $orgId,
            'name' => 'Kebun Cabai Ciwidey',
            'location' => 'Ciwidey, Jawa Barat',
        ])->assertCreated()->json('data.id');

        $plotId = $this->withToken($token)->postJson("/api/v1/farms/{$farmId}/plots", [
            'name' => 'Blok A1',
            'area' => 500,
        ])->assertCreated()->json('data.id');

        $crop = Crop::query()->firstOrFail();
        $cycleId = $this->withToken($token)->postJson('/api/v1/crop-cycles', [
            'farm_id' => $farmId,
            'plot_id' => $plotId,
            'crop_id' => $crop->id,
            'planting_date' => now()->subDays(25)->toDateString(),
            'growth_stage' => 'early_vegetative',
        ])->assertCreated()->json('data.id');

        // Context preview works live
        $this->withToken($token)
            ->getJson("/api/v1/ai/context-preview?farm_id={$farmId}&crop_cycle_id={$cycleId}")
            ->assertOk()
            ->assertJsonPath('data.crop_cycle.age_days', 25);

        // Knowledge CRUD
        $this->withToken($token)->postJson('/api/v1/knowledge', [
            'title' => 'SOP Irigasi Tetes Ciwidey',
            'content' => 'Pertahankan kelembapan tanah 50-65% pada fase vegetatif cabai.',
            'document_type' => 'sop',
            'knowledge_class' => 'expert_validated_practice',
            'crop_relevance' => $crop->name,
        ])->assertCreated();

        $this->withToken($token)->postJson('/api/v1/knowledge/local', [
            'title' => 'Kompos Sekam Bakar Lokal',
            'description' => 'Menjaga aerasi tanah lempung di musim hujan.',
            'farming_practice' => 'Campurkan sekam bakar pada bedengan sebelum tanam.',
            'location' => 'Ciwidey',
        ])->assertCreated();

        // Mock Gemini responses for Chat, Vision Diagnosis, and ACRE Structured JSON
        $visionJson = json_encode([
            'ringkasan_visual' => 'Terlihat bercak klorosis ringan pada tepi daun bawah.',
            'tingkat_risiko' => 'sedang',
            'tingkat_keyakinan' => 'sedang',
            'kemungkinan_kondisi' => [
                [
                    'nama' => 'Indikasi awal defisiensi nitrogen atau stres air',
                    'kategori' => 'defisiensi_hara',
                    'alasan_visual' => 'Penguningan merata pada daun tua bagian bawah.',
                ],
            ],
            'ketidakpastian' => ['Perlu pemeriksaan pH tanah dan EC larutan nutrisi untuk memastikan.'],
            'tindakan_awal' => [
                [
                    'langkah' => 'Periksa kelembapan media dan pH tanah di zona akar.',
                    'alasan' => 'pH terlalu rendah dapat menghambat serapan nitrogen.',
                    'catatan_keselamatan' => 'Jangan menaikkan dosis pupuk kimia sebelum uji pH.',
                ],
            ],
            'pertanyaan_lanjutan' => ['Apakah gejala muncul setelah hujan deras?'],
            'perlu_validasi_agronomis' => true,
        ], JSON_UNESCAPED_UNICODE);

        $acreJson = json_encode([
            'title' => 'Optimasi Irigasi & Pemulihan Tanah Vegetatif',
            'risk_level' => 'moderate',
            'recommendation_type' => 'irrigation',
            'confidence_level' => 'medium',
            'crop' => ['name' => $crop->name, 'age_days' => 25, 'growth_stage' => 'early_vegetative'],
            'condition' => [
                'summary' => 'Tanaman berumur 25 HST memasuki fase vegetatif aktif; sensor belum terpasang sehingga perlu pemantauan manual.',
                'observations' => ['Belum ada telemetri sensor IoT pada lahan ini.'],
                'data_quality' => 'Parsial (tanpa sensor IoT aktif)',
            ],
            'analysis' => [
                'findings' => ['Fase vegetatif memerlukan kestabilan kelembapan zona akar.'],
                'potential_risks' => ['Risiko stres kekeringan jika penyiraman tidak konsisten.'],
                'uncertainties' => ['Nilai kelembapan tanah aktual belum terukur oleh sensor.'],
            ],
            'recommendations' => [
                [
                    'action' => 'Jadwalkan penyiraman pagi singkat secara konsisten',
                    'reason' => 'Mendukung pembentukan akar dan tajuk vegetatif.',
                    'method' => 'Irigasi tetes 10-15 menit pagi hari sambil cek kelembapan manual.',
                    'timing' => 'Pagi pukul 06:30 WIB',
                    'required_resources' => ['Air irigasi bersih'],
                    'quantity' => null,
                    'unit' => null,
                    'safety_notes' => ['Hindari genangan berlebih di sekitar pangkal batang.'],
                ],
            ],
            'regenerative_considerations' => ['Tambahkan mulsa organik tipis untuk menjaga kelembapan dan mikroba tanah.'],
            'knowledge_references' => [
                [
                    'title' => 'SOP Irigasi Tetes Ciwidey',
                    'classification' => 'expert_validated_practice',
                    'note' => 'Acuan target kelembapan fase vegetatif.',
                ],
            ],
            'follow_up' => [
                'monitoring_interval' => '48 jam',
                'indicators' => ['Kelembapan tanah', 'Kecerahan warna daun muda'],
            ],
            'human_validation_required' => false,
        ], JSON_UNESCAPED_UNICODE);

        Http::fake([
            'generativelanguage.googleapis.com/*' => Http::sequence()
                ->push([
                    'candidates' => [['content' => ['parts' => [['text' => 'Berdasarkan SOP Irigasi Tetes Ciwidey, jaga kelembapan tanah 50-65% pada umur 25 HST.']]]]],
                    'usageMetadata' => ['promptTokenCount' => 120, 'candidatesTokenCount' => 45],
                ])
                ->push([
                    'candidates' => [['content' => ['parts' => [['text' => $visionJson]]]]],
                    'usageMetadata' => ['promptTokenCount' => 250, 'candidatesTokenCount' => 110],
                ])
                ->push([
                    'candidates' => [['content' => ['parts' => [['text' => $acreJson]]]]],
                    'usageMetadata' => ['promptTokenCount' => 300, 'candidatesTokenCount' => 190],
                ]),
        ]);

        // 1. Chatbot AI
        $chatRes = $this->withToken($token)->postJson('/api/v1/ai/chat', [
            'message' => 'Berapa target kelembapan tanah untuk irigasi cabai fase vegetatif?',
            'farm_id' => $farmId,
            'crop_cycle_id' => $cycleId,
            'mode' => 'precision',
        ])->assertOk();

        $this->assertStringContainsString('50-65%', (string) $chatRes->json('data.reply.content'));
        $this->assertNotEmpty($chatRes->json('data.sources'));
        $this->assertDatabaseCount('ai_conversations', 1);
        $this->assertDatabaseCount('ai_messages', 2);

        // 2. Kamera Diagnosa
        $pngBinary = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==');
        $fakeImage = UploadedFile::fake()->createWithContent('daun.png', $pngBinary);

        $diagRes = $this->withToken($token)->post('/api/v1/ai/analyze-image', [
            'photo' => $fakeImage,
            'farm_id' => $farmId,
            'crop_cycle_id' => $cycleId,
            'image_type' => 'leaf',
            'notes' => 'Daun bawah menguning ringan',
        ])->assertOk();

        $this->assertSame('sedang', $diagRes->json('data.diagnosis.tingkat_risiko'));
        $this->assertDatabaseCount('crop_photos', 1);

        // 3. Rekomendasi ACRE + Feedback Petani
        $recRes = $this->withToken($token)->postJson('/api/v1/ai/recommendations', [
            'farm_id' => $farmId,
            'crop_cycle_id' => $cycleId,
            'mode' => 'regen',
            'question' => 'Bagaimana strategi irigasi minggu ini?',
        ])->assertCreated();

        $recId = $recRes->json('data.id');
        $this->assertSame('regen', $recRes->json('data.mode'));
        $this->assertCount(1, $recRes->json('data.actions'));

        $this->withToken($token)->postJson("/api/v1/ai/recommendations/{$recId}/feedback", [
            'action_taken' => true,
            'result' => 'positive',
            'farmer_feedback' => 'Daun lebih segar setelah penyiraman pagi rutin.',
        ])->assertCreated();

        $this->assertDatabaseHas('recommendations', [
            'id' => $recId,
            'status' => 'implemented',
        ]);
    }
}
