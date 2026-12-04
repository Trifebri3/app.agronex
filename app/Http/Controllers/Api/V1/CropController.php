<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Crop\StoreCropRequest;
use App\Http\Resources\CropResource;
use App\Http\Resources\CropVarietyResource;
use App\Models\Crop;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CropController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = Crop::query()->with('varieties')->orderBy('name');

        if ($request->filled('category')) {
            $query->where('crop_category', (string) $request->string('category'));
        }

        if ($request->filled('search')) {
            $term = '%'.trim((string) $request->string('search')).'%';
            $query->where(function ($q) use ($term): void {
                $q->where('name', 'like', $term)
                    ->orWhere('scientific_name', 'like', $term);
            });
        }

        return response()->json([
            'data' => CropResource::collection($query->get()),
        ]);
    }

    public function store(StoreCropRequest $request): JsonResponse
    {
        $crop = Crop::query()->create($request->validated());

        return response()->json([
            'message' => 'Jenis tanaman berhasil ditambahkan.',
            'data' => new CropResource($crop->load('varieties')),
        ], 201);
    }

    public function varieties(Crop $crop): JsonResponse
    {
        return response()->json([
            'data' => CropVarietyResource::collection($crop->varieties()->orderBy('variety_name')->get()),
        ]);
    }

    public function storeVariety(Request $request, Crop $crop): JsonResponse
    {
        $validated = $request->validate([
            'variety_name' => ['required', 'string', 'max:140'],
            'growing_period_days' => ['nullable', 'integer', 'min:1', 'max:3650'],
            'characteristics' => ['nullable', 'array'],
        ]);

        $variety = $crop->varieties()->create($validated);

        return response()->json([
            'message' => 'Varietas tanaman berhasil ditambahkan.',
            'data' => new CropVarietyResource($variety),
        ], 201);
    }
}
