<?php

namespace App\Services\AI;

use App\Models\AiConversation;
use App\Models\AiMessage;
use App\Models\AiModel;
use App\Models\AiProvider;
use App\Models\AiRun;
use App\Models\CropCycle;
use App\Models\CropPhoto;
use App\Models\Farm;
use App\Models\MediaFile;
use App\Models\Recommendation;
use App\Models\RecommendationAction;
use App\Models\RecommendationEvidence;
use App\Models\SensorMeasurement;
use App\Models\User;
use App\Services\AI\Providers\GeminiProvider;
use App\Services\AI\Providers\LLMProviderInterface;
use App\Services\IAM\AuditLogService;
use App\Services\Knowledge\HybridKnowledgeRetrievalService;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class TerraIntelligenceService
{
    public function __construct(
        public GeminiProvider $geminiProvider,
        public HybridKnowledgeRetrievalService $knowledgeRetrieval,
        public AuditLogService $auditLog,
    ) {}

    public function activeProvider(): LLMProviderInterface
    {
        return $this->geminiProvider;
    }

    /**
     * Aggregate live farm, crop cycle (HST + growth stage), sensor readings, and recent field observations.
     *
     * @return array<string, mixed>
     */
    public function buildContext(?Farm $farm, ?CropCycle $cropCycle): array
    {
        $context = [
            'farm' => null,
            'crop_cycle' => null,
            'latest_sensors' => [],
            'recent_observations' => [],
            'data_quality_notes' => [],
        ];

        if ($farm !== null) {
            $context['farm'] = [
                'id' => $farm->id,
                'name' => $farm->name,
                'location' => $farm->location,
                'elevation' => $farm->elevation,
                'farming_mode' => $farm->farming_mode->value,
            ];

            $latestMeasurements = SensorMeasurement::query()
                ->with(['parameter', 'device'])
                ->where('farm_id', $farm->id)
                ->orderByDesc('measured_at')
                ->limit(40)
                ->get()
                ->unique('parameter_id')
                ->values();

            foreach ($latestMeasurements as $m) {
                $stale = $m->measured_at->lt(now()->subHours(6));
                $context['latest_sensors'][] = [
                    'measurement_id' => $m->id,
                    'parameter_code' => $m->parameter->code,
                    'parameter_name' => $m->parameter->name,
                    'value' => $m->measured_value,
                    'unit' => $m->unit,
                    'quality_status' => $stale ? 'stale' : $m->quality_status,
                    'measured_at' => $m->measured_at->toIso8601String(),
                    'device_name' => $m->device->device_name,
                ];
            }

            if ($context['latest_sensors'] === []) {
                $context['data_quality_notes'][] = 'Belum ada pembacaan sensor IoT pada lahan ini; rekomendasi akan bergantung pada observasi lapangan & pengetahuan agronomi.';
            }
        }

        if ($cropCycle !== null) {
            $cropCycle->loadMissing(['crop', 'variety', 'plot', 'observations' => fn ($q) => $q->orderByDesc('observation_date')->limit(3)]);

            $context['crop_cycle'] = [
                'id' => $cropCycle->id,
                'crop_name' => $cropCycle->crop->name,
                'scientific_name' => $cropCycle->crop->scientific_name,
                'variety' => $cropCycle->variety?->variety_name,
                'plot_name' => $cropCycle->plot?->name,
                'planting_date' => $cropCycle->planting_date->toDateString(),
                'age_days' => $cropCycle->age_days,
                'growth_stage' => $cropCycle->growth_stage->value,
                'status' => $cropCycle->status->value,
            ];

            foreach ($cropCycle->observations as $obs) {
                $context['recent_observations'][] = [
                    'date' => $obs->observation_date->toDateString(),
                    'plant_age_days' => $obs->plant_age_days,
                    'observed_stage' => $obs->observed_stage->value,
                    'plant_condition' => $obs->plant_condition->value,
                    'symptoms' => $obs->symptoms ?? [],
                    'notes' => $obs->notes,
                ];
            }
        } else {
            $context['data_quality_notes'][] = 'Siklus tanam spesifik tidak dipilih; rekomendasi bersifat umum tingkat lahan.';
        }

        return $context;
    }

    /**
     * Conversational AI Assistant grounded in Hybrid Knowledge & live farm/sensor/crop context.
     *
     * @param  array<string, mixed>  $data
     * @return array{conversation: AiConversation, reply: AiMessage, sources: array<int, array<string, mixed>>, context_used: array<string, mixed>}
     */
    public function chat(User $user, ?Farm $farm, ?CropCycle $cropCycle, array $data, Request $request): array
    {
        $provider = $this->activeProvider();
        $messageText = (string) $data['message'];
        $mode = (string) ($data['mode'] ?? ($farm?->farming_mode->value ?? 'precision'));

        $channel = (string) ($data['channel'] ?? 'web');

        $context = $this->buildContext($farm, $cropCycle);
        $sources = $this->knowledgeRetrieval->retrieve(
            queryText: $messageText,
            cropName: $context['crop_cycle']['crop_name'] ?? null,
            growthStage: $context['crop_cycle']['growth_stage'] ?? null,
            location: $context['farm']['location'] ?? null,
        );

        $conversation = ! empty($data['conversation_id'])
            ? AiConversation::query()->where('id', $data['conversation_id'])->where('user_id', $user->id)->firstOrFail()
            : AiConversation::query()->create([
                'user_id' => $user->id,
                'farm_id' => $farm?->id,
                'crop_cycle_id' => $cropCycle?->id,
                'title' => mb_substr($messageText, 0, 80),
                'mode' => $mode,
            ]);

        AiMessage::query()->create([
            'conversation_id' => $conversation->id,
            'role' => 'user',
            'content' => $messageText,
            'created_at' => now(),
        ]);

        $providerModel = $this->resolveProviderAndModel($provider);

        try {
            $history = $conversation->messages()
                ->orderBy('created_at')
                ->limit(10)
                ->get()
                ->map(fn (AiMessage $m): array => ['role' => $m->role, 'content' => $m->content])
                ->all();

            $systemPrompt = $this->buildChatSystemPrompt($mode, $context, $sources, $channel);
            $response = $provider->generateText($systemPrompt, $history);

            $assistantMessage = AiMessage::query()->create([
                'conversation_id' => $conversation->id,
                'role' => 'assistant',
                'content' => $response['text'],
                'model_id' => $providerModel['model']?->id,
                'token_usage' => $response['usage'],
                'metadata' => ['sources' => $sources],
                'created_at' => now(),
            ]);

            AiRun::query()->create([
                'conversation_id' => $conversation->id,
                'provider_id' => $providerModel['provider']?->id,
                'model_id' => $providerModel['model']?->id,
                'user_id' => $user->id,
                'task_type' => 'chat',
                'input_reference' => ['farm_id' => $farm?->id, 'crop_cycle_id' => $cropCycle?->id],
                'output_reference' => ['message_id' => $assistantMessage->id],
                'status' => 'completed',
                'latency_ms' => $response['latency_ms'],
            ]);

            return [
                'conversation' => $conversation->fresh(),
                'reply' => $assistantMessage,
                'sources' => $sources,
                'context_used' => $context,
            ];
        } catch (RuntimeException $e) {
            AiRun::query()->create([
                'conversation_id' => $conversation->id,
                'provider_id' => $providerModel['provider']?->id,
                'model_id' => $providerModel['model']?->id,
                'user_id' => $user->id,
                'task_type' => 'chat',
                'status' => $provider->isAvailable() ? 'failed' : 'provider_unconfigured',
                'error_message' => $e->getMessage(),
            ]);

            throw $e;
        }
    }

    /**
     * Multimodal Plant & Field Camera Diagnosis via Vision LLM.
     *
     * @param  array<string, mixed>  $data
     * @return array{diagnosis: array<string, mixed>, media_url: string, ai_run_id: string}
     */
    public function analyzeImage(
        User $user,
        UploadedFile $photo,
        ?Farm $farm,
        ?CropCycle $cropCycle,
        array $data,
        Request $request,
    ): array {
        $provider = $this->activeProvider();
        $channel = (string) ($data['channel'] ?? 'web');

        $context = $this->buildContext($farm, $cropCycle);
        $notes = (string) ($data['notes'] ?? '');
        $imageType = (string) ($data['image_type'] ?? 'leaf');

        $storedPath = $photo->store('diagnoses/'.($farm?->id ?? $user->id), 'public');

        $media = MediaFile::query()->create([
            'user_id' => $user->id,
            'farm_id' => $farm?->id,
            'file_name' => $photo->getClientOriginalName(),
            'storage_disk' => 'public',
            'storage_path' => $storedPath,
            'mime_type' => $photo->getMimeType() ?? 'image/jpeg',
            'file_size' => $photo->getSize() ?: 0,
            'metadata' => ['purpose' => 'ai_camera_diagnosis', 'image_type' => $imageType],
        ]);

        if ($cropCycle !== null) {
            CropPhoto::query()->create([
                'crop_cycle_id' => $cropCycle->id,
                'media_id' => $media->id,
                'image_type' => $imageType,
                'captured_at' => now(),
                'metadata' => ['ai_diagnosis' => true],
            ]);
        }

        $providerModel = $this->resolveProviderAndModel($provider);

        try {
            $base64 = base64_encode((string) file_get_contents($photo->getRealPath()));
            $mime = $photo->getMimeType() ?? 'image/jpeg';

            $systemPrompt = <<<'PROMPT'
Anda adalah agronomis spesialis diagnosa visual Platform TERRA (APP AGRONEX).
Analisis foto tanaman atau lahan yang diunggah dalam BAHASA INDONESIA.
Aturan ketat:
1. Jangan pernah mengarang kepastian 100% jika foto buram, pencahayaan kurang, atau gejala mirip beberapa penyebab. Cantumkan ketidakpastian secara jujur.
2. Jangan mengarang dosis pestisida kimia sintetis yang berbahaya; utamakan verifikasi lapangan, PHT, dan prinsip keselamatan.
3. Kembalikan JSON VALID dengan skema persis berikut:
{
  "ringkasan_visual": "string",
  "tingkat_risiko": "rendah|sedang|tinggi|kritis",
  "tingkat_keyakinan": "rendah|sedang|tinggi",
  "kemungkinan_kondisi": [
    { "nama": "string", "kategori": "hama|penyakit|defisiensi_hara|stres_lingkungan|sehat", "alasan_visual": "string" }
  ],
  "ketidakpastian": ["string"],
  "tindakan_awal": [
    { "langkah": "string", "alasan": "string", "catatan_keselamatan": "string" }
  ],
  "pertanyaan_lanjutan": ["string"],
  "perlu_validasi_agronomis": true
}
PROMPT;

            $userPrompt = "Konteks Lahan & Tanaman:\n".json_encode($context, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE)
                ."\nBagian Foto: {$imageType}"
                .($notes !== '' ? "\nCatatan Petani: {$notes}" : '');

            $result = $provider->analyzeImage($systemPrompt, $userPrompt, $base64, $mime);

            $run = AiRun::query()->create([
                'provider_id' => $providerModel['provider']?->id,
                'model_id' => $providerModel['model']?->id,
                'user_id' => $user->id,
                'task_type' => 'image_diagnosis',
                'input_reference' => ['media_id' => $media->id, 'farm_id' => $farm?->id, 'crop_cycle_id' => $cropCycle?->id],
                'output_reference' => $result['json'],
                'status' => 'completed',
                'latency_ms' => $result['latency_ms'],
            ]);

            $this->auditLog->record(
                action: 'ai.image_diagnosed',
                entityType: 'ai_run',
                entityId: $run->id,
                user: $user,
                organizationId: $farm?->organization_id,
                farmId: $farm?->id,
                metadata: ['media_id' => $media->id, 'risk' => $result['json']['tingkat_risiko'] ?? null],
                request: $request,
            );

            return [
                'diagnosis' => $result['json'],
                'media_url' => $media->getUrl(),
                'ai_run_id' => $run->id,
            ];
        } catch (RuntimeException $e) {
            AiRun::query()->create([
                'provider_id' => $providerModel['provider']?->id,
                'model_id' => $providerModel['model']?->id,
                'user_id' => $user->id,
                'task_type' => 'image_diagnosis',
                'input_reference' => ['media_id' => $media->id],
                'status' => $provider->isAvailable() ? 'failed' : 'provider_unconfigured',
                'error_message' => $e->getMessage(),
            ]);

            throw $e;
        }
    }

    /**
     * AGRONEX Contextual Recommendation Engine (ACRE) — 10-Stage Decision Pipeline.
     */
    public function generateAcreRecommendation(
        User $user,
        Farm $farm,
        ?CropCycle $cropCycle,
        string $mode,
        ?string $focusQuestion,
        Request $request,
    ): Recommendation {
        $provider = $this->activeProvider();
        $channel = (string) ($data['channel'] ?? 'web');

        $context = $this->buildContext($farm, $cropCycle);
        $queryText = ($focusQuestion ?? 'rekomendasi keputusan budidaya irigasi pemupukan kesehatan tanaman').' '.$mode;

        $sources = $this->knowledgeRetrieval->retrieve(
            queryText: $queryText,
            cropName: $context['crop_cycle']['crop_name'] ?? null,
            growthStage: $context['crop_cycle']['growth_stage'] ?? null,
            location: $farm->location,
            limit: 6,
        );

        $providerModel = $this->resolveProviderAndModel($provider);

        $modeDirective = $mode === 'regen'
            ? 'MODE REGENERATIF: Prioritaskan kesehatan tanah, bahan organik, konservasi air, keanekaragaman hayati, pengetahuan lokal terverifikasi, dan pengurangan ketergantungan input kimia eksternal, sambil tetap menjaga keamanan tanaman dan kelayakan ekonomi.'
            : 'MODE PRESISI: Prioritaskan pemenuhan kebutuhan tanaman berbasis data sensor, efisiensi irigasi & nutrisi, serta optimasi hasil panen yang aman.';

        $systemPrompt = <<<PROMPT
Anda adalah AGRONEX Contextual Recommendation Engine (ACRE) pada Platform TERRA.
Tugas Anda menyusun REKOMENDASI KEPUTUSAN PERTANIAN yang terstruktur, dapat dijelaskan, dan berbasis bukti dalam BAHASA INDONESIA.
{$modeDirective}

Aturan Wajib:
1. Bedakan secara eksplisit antara Bukti Ilmiah/SOP Tervalidasi vs Pengetahuan Lokal Petani. Jangan menyajikan pengetahuan lokal belum terverifikasi sebagai fakta ilmiah baku.
2. Jika data sensor atau umur tanaman kurang lengkap, cantumkan pada "uncertainties" dan jangan mengarang dosis/takaran angka fiktif (isi quantity: null, unit: null jika dasar hitung tidak lengkap).
3. Keluarkan HANYA JSON valid dengan skema persis berikut:
{
  "title": "string judul singkat keputusan",
  "risk_level": "low|moderate|high|critical",
  "recommendation_type": "irrigation|fertilization|pest_disease|regenerative|general",
  "confidence_level": "low|medium|high",
  "crop": { "name": "string", "age_days": 0, "growth_stage": "string" },
  "condition": { "summary": "string", "observations": ["string"], "data_quality": "string" },
  "analysis": { "findings": ["string"], "potential_risks": ["string"], "uncertainties": ["string"] },
  "recommendations": [
    {
      "action": "string",
      "reason": "string",
      "method": "string",
      "timing": "string",
      "required_resources": ["string"],
      "quantity": null,
      "unit": null,
      "safety_notes": ["string"]
    }
  ],
  "regenerative_considerations": ["string"],
  "knowledge_references": [
    { "title": "string", "classification": "scientific_evidence|local_experience|expert_validated_practice|institutional_guideline", "note": "string" }
  ],
  "follow_up": { "monitoring_interval": "string", "indicators": ["string"] },
  "human_validation_required": false
}
PROMPT;

        $userPrompt = "KONTEKS LAHAN, TANAMAN & SENSOR:\n".json_encode($context, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE)
            ."\n\nREFERENSI BASIS PENGETAHUAN HIBRIDA:\n".json_encode($sources, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE)
            .($focusQuestion ? "\n\nFOKUS PERTANYAAN PETANI: {$focusQuestion}" : '');

        try {
            $result = $provider->generateStructured($systemPrompt, $userPrompt);
            $structured = $result['json'];

            // Validasi struktur inti ACRE sebelum disimpan
            if (empty($structured['condition']['summary']) || ! is_array($structured['recommendations'] ?? null)) {
                throw new RuntimeException('Output rekomendasi ACRE tidak memenuhi skema standar (condition/recommendations hilang).');
            }

            return DB::transaction(function () use ($user, $farm, $cropCycle, $mode, $providerModel, $result, $structured, $sources, $context, $request): Recommendation {
                $run = AiRun::query()->create([
                    'provider_id' => $providerModel['provider']?->id,
                    'model_id' => $providerModel['model']?->id,
                    'user_id' => $user->id,
                    'task_type' => 'acre_recommendation',
                    'input_reference' => ['farm_id' => $farm->id, 'crop_cycle_id' => $cropCycle?->id, 'mode' => $mode],
                    'output_reference' => ['title' => $structured['title'] ?? 'Rekomendasi ACRE'],
                    'status' => 'completed',
                    'latency_ms' => $result['latency_ms'],
                ]);

                $recommendation = Recommendation::query()->create([
                    'farm_id' => $farm->id,
                    'plot_id' => $cropCycle?->plot_id,
                    'crop_cycle_id' => $cropCycle?->id,
                    'ai_run_id' => $run->id,
                    'created_by' => $user->id,
                    'title' => (string) ($structured['title'] ?? 'Rekomendasi Keputusan Lahan '.$farm->name),
                    'mode' => $mode,
                    'condition_summary' => (string) $structured['condition']['summary'],
                    'analysis' => is_array($structured['analysis'] ?? null) ? $structured['analysis'] : [],
                    'structured_output' => $structured,
                    'risk_level' => in_array($structured['risk_level'] ?? '', ['low', 'moderate', 'high', 'critical'], true)
                        ? (string) $structured['risk_level']
                        : 'moderate',
                    'recommendation_type' => (string) ($structured['recommendation_type'] ?? 'general'),
                    'status' => 'active',
                    'confidence_level' => in_array($structured['confidence_level'] ?? '', ['low', 'medium', 'high'], true)
                        ? (string) $structured['confidence_level']
                        : 'medium',
                    'human_validation_required' => (bool) ($structured['human_validation_required'] ?? false),
                ]);

                foreach ($structured['recommendations'] as $actionItem) {
                    if (! is_array($actionItem) || empty($actionItem['action'])) {
                        continue;
                    }
                    RecommendationAction::query()->create([
                        'recommendation_id' => $recommendation->id,
                        'action_name' => (string) $actionItem['action'],
                        'description' => trim(((string) ($actionItem['reason'] ?? '')).' '.((string) ($actionItem['method'] ?? ''))),
                        'timing' => isset($actionItem['timing']) ? (string) $actionItem['timing'] : null,
                        'required_materials' => is_array($actionItem['required_resources'] ?? null) ? $actionItem['required_resources'] : [],
                        'quantity' => is_numeric($actionItem['quantity'] ?? null) ? (float) $actionItem['quantity'] : null,
                        'unit' => isset($actionItem['unit']) ? (string) $actionItem['unit'] : null,
                        'safety_notes' => is_array($actionItem['safety_notes'] ?? null) ? $actionItem['safety_notes'] : [],
                    ]);
                }

                foreach ($sources as $src) {
                    RecommendationEvidence::query()->create([
                        'recommendation_id' => $recommendation->id,
                        'knowledge_document_id' => $src['source_type'] === 'knowledge_document' ? $src['id'] : null,
                        'evidence_type' => (string) $src['knowledge_class'],
                        'excerpt' => $src['title'].' — '.$src['excerpt'],
                        'relevance_score' => $src['relevance_score'],
                    ]);
                }

                if ($context['latest_sensors'] !== []) {
                    RecommendationEvidence::query()->create([
                        'recommendation_id' => $recommendation->id,
                        'sensor_measurement_reference' => $context['latest_sensors'],
                        'evidence_type' => 'sensor_telemetry',
                        'excerpt' => 'Snapshot '.count($context['latest_sensors']).' parameter sensor IoT terbaru saat rekomendasi dibuat.',
                        'relevance_score' => 1.0,
                    ]);
                }

                $this->auditLog->record(
                    action: 'acre.recommendation_generated',
                    entityType: 'recommendation',
                    entityId: $recommendation->id,
                    user: $user,
                    organizationId: $farm->organization_id,
                    farmId: $farm->id,
                    metadata: ['mode' => $mode, 'risk_level' => $recommendation->risk_level],
                    request: $request,
                );

                return $recommendation->load(['farm', 'cropCycle.crop', 'actions', 'evidence', 'feedback']);
            });
        } catch (RuntimeException $e) {
            AiRun::query()->create([
                'provider_id' => $providerModel['provider']?->id,
                'model_id' => $providerModel['model']?->id,
                'user_id' => $user->id,
                'task_type' => 'acre_recommendation',
                'input_reference' => ['farm_id' => $farm->id, 'mode' => $mode],
                'status' => $provider->isAvailable() ? 'failed' : 'provider_unconfigured',
                'error_message' => $e->getMessage(),
            ]);

            throw $e;
        }
    }

    /**
     * @param  array<string, mixed>  $context
     * @param  array<int, array<string, mixed>>  $sources
     */
    protected function buildChatSystemPrompt(string $mode, array $context, array $sources, string $channel = 'web'): string
    {
        $channelDirective = $channel === 'whatsapp'
            ? "- Format jawaban khusus WhatsApp: ringkas, langsung ke inti (maksimal ~200 kata), gunakan *tebal* (satu bintang) untuk poin penting, _miring_ bila perlu, dan bullet '• '. JANGAN gunakan heading Markdown (###), bold dua bintang (**), garis (---), atau tabel Markdown.\n"
            : '';

        return "Anda adalah Asisten Agronomi Cerdas Platform TERRA (APP AGRONEX). Jawab seluruh pertanyaan petani dalam BAHASA INDONESIA yang jelas, praktis, dan berbasis bukti.\n"
            ."Mode aktif: {$mode}.\n"
            ."Aturan penting:\n"
            ."- Selalu rujuk data lahan, umur HST, sensor IoT, dan sumber pengetahuan yang tersedia di bawah.\n"
            ."- Bedakan secara jelas mana yang merupakan Bukti Ilmiah/SOP Tervalidasi dan mana yang merupakan Pengetahuan Lokal Petani.\n"
            ."- Jika data sensor atau konteks tanaman belum ada, nyatakan dengan jujur dan minta informasi tambahan — jangan mengarang angka takaran.\n"
            .$channelDirective."\n"
            ."KONTEKS LAHAN & SENSOR:\n".json_encode($context, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE)
            ."\n\nSUMBER PENGETAHUAN HIBRIDA:\n".json_encode($sources, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
    }

    /**
     * @return array{provider: ?AiProvider, model: ?AiModel}
     */
    protected function resolveProviderAndModel(LLMProviderInterface $provider): array
    {
        $dbProvider = AiProvider::query()->where('provider_code', $provider->providerCode())->first();
        $dbModel = $dbProvider !== null
            ? AiModel::query()->where('provider_id', $dbProvider->id)->where('model_name', $provider->modelName())->first()
            : null;

        return ['provider' => $dbProvider, 'model' => $dbModel];
    }
}
