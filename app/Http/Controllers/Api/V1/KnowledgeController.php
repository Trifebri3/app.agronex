<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\KnowledgeCategory;
use App\Models\KnowledgeDocument;
use App\Models\LocalKnowledgeRecord;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class KnowledgeController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $docsQuery = KnowledgeDocument::query()
            ->with('category:id,name,slug')
            ->orderByDesc('updated_at');

        if ($request->filled('search')) {
            $term = '%'.trim((string) $request->string('search')).'%';
            $docsQuery->where(function ($q) use ($term): void {
                $q->where('title', 'like', $term)->orWhere('content', 'like', $term);
            });
        }

        if ($request->filled('knowledge_class')) {
            $docsQuery->where('knowledge_class', (string) $request->string('knowledge_class'));
        }

        return response()->json([
            'data' => [
                'categories' => KnowledgeCategory::query()->orderBy('name')->get(),
                'documents' => $docsQuery->limit(50)->get(),
                'local_knowledge' => LocalKnowledgeRecord::query()
                    ->with(['contributor:id,name', 'crop:id,name'])
                    ->orderByDesc('created_at')
                    ->limit(50)
                    ->get(),
            ],
        ]);
    }

    public function storeDocument(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'category_id' => ['nullable', 'string', 'exists:knowledge_categories,id'],
            'title' => ['required', 'string', 'max:200'],
            'content' => ['required', 'string', 'max:15000'],
            'document_type' => ['required', 'string', Rule::in(['sop', 'scientific_paper', 'regen_guideline', 'crop_guide', 'local_practice'])],
            'knowledge_class' => ['required', 'string', Rule::in([
                'scientific_evidence',
                'local_experience',
                'expert_validated_practice',
                'institutional_guideline',
                'historical_farm_data',
                'ai_generated_hypothesis',
            ])],
            'source_name' => ['nullable', 'string', 'max:160'],
            'source_url' => ['nullable', 'url', 'max:255'],
            'author' => ['nullable', 'string', 'max:140'],
            'location_relevance' => ['nullable', 'string', 'max:120'],
            'crop_relevance' => ['nullable', 'string', 'max:120'],
        ]);

        $document = KnowledgeDocument::query()->create(array_merge($validated, [
            'validation_status' => 'approved',
            'approved_by' => $request->user()->id,
            'published_at' => now(),
        ]));

        return response()->json([
            'message' => 'Dokumen pengetahuan berhasil ditambahkan ke basis pengetahuan hibrida.',
            'data' => $document->load('category'),
        ], 201);
    }

    public function storeLocalKnowledge(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:200'],
            'description' => ['required', 'string', 'max:2000'],
            'farming_practice' => ['required', 'string', 'max:3000'],
            'location' => ['nullable', 'string', 'max:140'],
            'crop_id' => ['nullable', 'string', 'exists:crops,id'],
        ]);

        $record = LocalKnowledgeRecord::query()->create(array_merge($validated, [
            'contributor_id' => $request->user()->id,
            'validation_status' => 'unverified',
        ]));

        return response()->json([
            'message' => 'Catatan pengetahuan lokal berhasil direkam (status: belum terverifikasi ilmiah).',
            'data' => $record->load(['contributor:id,name', 'crop:id,name']),
        ], 201);
    }

    public function approve(Request $request, KnowledgeDocument $document): JsonResponse
    {
        $document->update([
            'validation_status' => 'approved',
            'approved_by' => $request->user()->id,
            'published_at' => $document->published_at ?? now(),
        ]);

        return response()->json([
            'message' => 'Dokumen pengetahuan telah disetujui.',
            'data' => $document,
        ]);
    }
}
