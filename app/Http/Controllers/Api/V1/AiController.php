<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AiConversation;
use App\Models\AiProvider;
use App\Models\CropCycle;
use App\Models\Farm;
use App\Models\Recommendation;
use App\Models\RecommendationFeedback;
use App\Services\AI\TerraIntelligenceService;
use App\Services\IAM\RbacService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use RuntimeException;

class AiController extends Controller
{
    public function __construct(
        public TerraIntelligenceService $intelligence,
        public RbacService $rbac,
    ) {}

    public function status(): JsonResponse
    {
        $active = $this->intelligence->activeProvider();

        return response()->json([
            'data' => [
                'active_provider' => $active->providerCode(),
                'active_model' => $active->modelName(),
                'configured' => $active->isAvailable(),
                'capabilities' => $active->capabilities(),
                'providers' => AiProvider::query()->with('models')->get(),
            ],
        ]);
    }

    public function contextPreview(Request $request): JsonResponse
    {
        $farm = null;
        $cycle = null;

        if ($request->filled('farm_id')) {
            $farm = Farm::query()->findOrFail((string) $request->string('farm_id'));
            Gate::authorize('view', $farm);
        }

        if ($request->filled('crop_cycle_id')) {
            $cycle = CropCycle::query()->findOrFail((string) $request->string('crop_cycle_id'));
            Gate::authorize('view', $cycle);
            $farm = $farm ?? $cycle->farm;
        }

        $context = $this->intelligence->buildContext($farm, $cycle);

        return response()->json(['data' => $context]);
    }

    public function conversations(Request $request): JsonResponse
    {
        $conversations = AiConversation::query()
            ->where('user_id', $request->user()->id)
            ->with(['farm:id,name', 'cropCycle.crop:id,name'])
            ->withCount('messages')
            ->orderByDesc('updated_at')
            ->limit(30)
            ->get();

        return response()->json(['data' => $conversations]);
    }

    public function showConversation(Request $request, AiConversation $conversation): JsonResponse
    {
        if ($conversation->user_id !== $request->user()->id) {
            abort(403, 'Anda tidak memiliki izin membuka percakapan ini.');
        }

        $conversation->load(['messages' => fn ($q) => $q->orderBy('created_at'), 'farm:id,name', 'cropCycle.crop:id,name']);

        return response()->json(['data' => $conversation]);
    }

    public function chat(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'message' => ['required', 'string', 'max:3000'],
            'conversation_id' => ['nullable', 'string', 'exists:ai_conversations,id'],
            'farm_id' => ['nullable', 'string', 'exists:farms,id'],
            'crop_cycle_id' => ['nullable', 'string', 'exists:crop_cycles,id'],
            'mode' => ['nullable', 'string', Rule::in(['precision', 'regen', 'diagnosis'])],
        ]);

        $farm = null;
        $cycle = null;

        if (! empty($validated['farm_id'])) {
            $farm = Farm::query()->findOrFail($validated['farm_id']);
            Gate::authorize('view', $farm);
        }

        if (! empty($validated['crop_cycle_id'])) {
            $cycle = CropCycle::query()->findOrFail($validated['crop_cycle_id']);
            Gate::authorize('view', $cycle);
            $farm = $farm ?? $cycle->farm;
        }

        try {
            $result = $this->intelligence->chat($request->user(), $farm, $cycle, $validated, $request);

            return response()->json([
                'message' => 'Jawaban AI berhasil dihasilkan.',
                'data' => $result,
            ]);
        } catch (RuntimeException $e) {
            return response()->json([
                'message' => $e->getMessage(),
                'code' => $this->intelligence->activeProvider()->isAvailable() ? 'ai_error' : 'provider_unconfigured',
            ], 503);
        }
    }

    public function analyzeImage(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'photo' => ['required', 'file', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
            'farm_id' => ['nullable', 'string', 'exists:farms,id'],
            'crop_cycle_id' => ['nullable', 'string', 'exists:crop_cycles,id'],
            'image_type' => ['nullable', 'string', Rule::in(['canopy', 'leaf', 'stem', 'fruit', 'root', 'soil', 'pest', 'general'])],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $farm = null;
        $cycle = null;

        if (! empty($validated['farm_id'])) {
            $farm = Farm::query()->findOrFail($validated['farm_id']);
            Gate::authorize('view', $farm);
        }

        if (! empty($validated['crop_cycle_id'])) {
            $cycle = CropCycle::query()->findOrFail($validated['crop_cycle_id']);
            Gate::authorize('uploadPhoto', $cycle);
            $farm = $farm ?? $cycle->farm;
        }

        try {
            $result = $this->intelligence->analyzeImage(
                user: $request->user(),
                photo: $request->file('photo'),
                farm: $farm,
                cropCycle: $cycle,
                data: $validated,
                request: $request,
            );

            return response()->json([
                'message' => 'Diagnosa visual kamera berhasil diproses.',
                'data' => $result,
            ]);
        } catch (RuntimeException $e) {
            return response()->json([
                'message' => $e->getMessage(),
                'code' => $this->intelligence->activeProvider()->isAvailable() ? 'ai_error' : 'provider_unconfigured',
            ], 503);
        }
    }

    public function recommendations(Request $request): JsonResponse
    {
        $farmIds = $this->rbac->accessibleFarmIds($request->user());

        $query = Recommendation::query()
            ->whereIn('farm_id', $farmIds)
            ->with(['farm:id,name,farming_mode', 'cropCycle.crop:id,name', 'actions', 'evidence', 'feedback.user:id,name'])
            ->orderByDesc('created_at');

        if ($request->filled('farm_id')) {
            $query->where('farm_id', (string) $request->string('farm_id'));
        }

        return response()->json(['data' => $query->limit(30)->get()]);
    }

    public function generateRecommendation(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'farm_id' => ['required', 'string', 'exists:farms,id'],
            'crop_cycle_id' => ['nullable', 'string', 'exists:crop_cycles,id'],
            'mode' => ['nullable', 'string', Rule::in(['precision', 'regen'])],
            'question' => ['nullable', 'string', 'max:1500'],
        ]);

        $farm = Farm::query()->findOrFail($validated['farm_id']);
        Gate::authorize('view', $farm);

        $cycle = null;
        if (! empty($validated['crop_cycle_id'])) {
            $cycle = CropCycle::query()->findOrFail($validated['crop_cycle_id']);
            Gate::authorize('view', $cycle);
        }

        $mode = $validated['mode'] ?? ($farm->farming_mode->value === 'regen' ? 'regen' : 'precision');

        try {
            $recommendation = $this->intelligence->generateAcreRecommendation(
                user: $request->user(),
                farm: $farm,
                cropCycle: $cycle,
                mode: $mode,
                focusQuestion: $validated['question'] ?? null,
                request: $request,
            );

            return response()->json([
                'message' => 'Rekomendasi keputusan pertanian (ACRE) berhasil dibuat.',
                'data' => $recommendation,
            ], 201);
        } catch (RuntimeException $e) {
            return response()->json([
                'message' => $e->getMessage(),
                'code' => $this->intelligence->activeProvider()->isAvailable() ? 'ai_error' : 'provider_unconfigured',
            ], 503);
        }
    }

    public function submitFeedback(Request $request, Recommendation $recommendation): JsonResponse
    {
        Gate::authorize('view', $recommendation->farm);

        $validated = $request->validate([
            'action_taken' => ['required', 'boolean'],
            'implementation_date' => ['nullable', 'date'],
            'result' => ['required', 'string', Rule::in(['positive', 'neutral', 'negative', 'pending'])],
            'farmer_feedback' => ['nullable', 'string', 'max:2000'],
        ]);

        $feedback = RecommendationFeedback::query()->create(array_merge($validated, [
            'recommendation_id' => $recommendation->id,
            'user_id' => $request->user()->id,
        ]));

        if ($validated['action_taken']) {
            $recommendation->update(['status' => 'implemented']);
        }

        return response()->json([
            'message' => 'Umpan balik penerapan rekomendasi berhasil dicatat.',
            'data' => $feedback->load('user:id,name'),
        ], 201);
    }
}
