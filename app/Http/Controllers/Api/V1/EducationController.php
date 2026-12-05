<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\EducationEnrollment;
use App\Models\EducationEvent;
use App\Models\EducationMaterial;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class EducationController extends Controller
{
    public function events(Request $request): JsonResponse
    {
        $userId = $request->user()->id;
        $enrolledIds = EducationEnrollment::query()
            ->where('user_id', $userId)
            ->where('status', '!=', 'cancelled')
            ->pluck('event_id')
            ->all();

        $events = EducationEvent::query()
            ->orderBy('starts_at')
            ->limit(40)
            ->get()
            ->map(fn (EducationEvent $ev): array => array_merge($ev->toArray(), [
                'is_enrolled' => in_array($ev->id, $enrolledIds, true),
            ]));

        return response()->json(['data' => $events]);
    }

    public function enroll(Request $request, EducationEvent $event): JsonResponse
    {
        $existing = EducationEnrollment::query()
            ->where('event_id', $event->id)
            ->where('user_id', $request->user()->id)
            ->first();

        if ($existing !== null && $existing->status !== 'cancelled') {
            return response()->json([
                'message' => 'Anda sudah terdaftar pada seminar/pelatihan ini.',
                'data' => $existing,
            ]);
        }

        if ($event->enrolled_count >= $event->capacity) {
            return response()->json([
                'message' => 'Maaf, kuota peserta untuk acara ini sudah penuh.',
            ], 422);
        }

        $enrollment = EducationEnrollment::query()->updateOrCreate(
            ['event_id' => $event->id, 'user_id' => $request->user()->id],
            ['status' => 'registered', 'registered_at' => now()],
        );

        $event->increment('enrolled_count');

        return response()->json([
            'message' => 'Pendaftaran seminar/pelatihan berhasil dikonfirmasi.',
            'data' => $enrollment,
        ], 201);
    }

    public function materials(Request $request): JsonResponse
    {
        $query = EducationMaterial::query()->orderByDesc('published_at');

        if ($request->filled('category')) {
            $query->where('category', (string) $request->string('category'));
        }

        if ($request->filled('material_type')) {
            $query->where('material_type', (string) $request->string('material_type'));
        }

        if ($request->filled('search')) {
            $term = '%'.trim((string) $request->string('search')).'%';
            $query->where(function ($q) use ($term): void {
                $q->where('title', 'like', $term)
                    ->orWhere('summary', 'like', $term)
                    ->orWhere('content', 'like', $term);
            });
        }

        return response()->json(['data' => $query->limit(60)->get()]);
    }

    public function showMaterial(EducationMaterial $material): JsonResponse
    {
        $material->increment('views_count');

        return response()->json(['data' => $material->fresh()]);
    }

    public function storeMaterial(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:200'],
            'material_type' => ['required', 'string', Rule::in(['article', 'module', 'video_guide', 'sop_sheet'])],
            'category' => ['required', 'string', Rule::in(['budidaya', 'iot_otomasi', 'regeneratif', 'hama_penyakit', 'bisnis_tani'])],
            'summary' => ['required', 'string', 'max:1000'],
            'content' => ['required', 'string', 'max:20000'],
            'estimated_minutes' => ['nullable', 'integer', 'min:1', 'max:180'],
            'resource_url' => ['nullable', 'url', 'max:255'],
        ]);

        $material = EducationMaterial::query()->create(array_merge($validated, [
            'author_name' => $request->user()->name,
            'estimated_minutes' => $validated['estimated_minutes'] ?? 8,
            'published_at' => now(),
        ]));

        return response()->json([
            'message' => 'Materi edukasi baru berhasil diterbitkan.',
            'data' => $material,
        ], 201);
    }
}
