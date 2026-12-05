<?php

namespace App\Services\Knowledge;

use App\Models\KnowledgeDocument;
use App\Models\LocalKnowledgeRecord;

class HybridKnowledgeRetrievalService
{
    /**
     * Retrieve and rank relevant scientific/SOP documents and local knowledge records,
     * preserving strict knowledge class attribution.
     *
     * @return array<int, array<string, mixed>>
     */
    public function retrieve(
        string $queryText,
        ?string $cropName = null,
        ?string $growthStage = null,
        ?string $location = null,
        int $limit = 5,
    ): array {
        $keywords = $this->extractKeywords($queryText.' '.($cropName ?? '').' '.($location ?? ''));
        $results = [];

        $docs = KnowledgeDocument::query()
            ->where('validation_status', 'approved')
            ->get();

        foreach ($docs as $doc) {
            $score = 0.0;
            $haystack = strtolower($doc->title.' '.$doc->content.' '.($doc->crop_relevance ?? '').' '.($doc->location_relevance ?? ''));

            foreach ($keywords as $kw) {
                if (str_contains($haystack, $kw)) {
                    $score += 1.0;
                }
            }

            if ($cropName !== null && $doc->crop_relevance !== null) {
                if (strtolower($doc->crop_relevance) === strtolower($cropName) || strtolower($doc->crop_relevance) === 'all') {
                    $score += 2.5;
                }
            }

            if ($growthStage !== null && $doc->growth_stage_relevance === $growthStage) {
                $score += 1.5;
            }

            if ($score > 0 || count($results) < 2) {
                $results[] = [
                    'source_type' => 'knowledge_document',
                    'id' => $doc->id,
                    'title' => $doc->title,
                    'knowledge_class' => $doc->knowledge_class,
                    'validation_status' => $doc->validation_status,
                    'source_name' => $doc->source_name,
                    'excerpt' => $this->sanitizeForPrompt(mb_substr($doc->content, 0, 520)),
                    'relevance_score' => round(min(1.0, ($score + 0.5) / 6.0), 3),
                ];
            }
        }

        $localRecords = LocalKnowledgeRecord::query()->get();
        foreach ($localRecords as $local) {
            $score = 0.0;
            $haystack = strtolower($local->title.' '.$local->description.' '.$local->farming_practice.' '.($local->location ?? ''));

            foreach ($keywords as $kw) {
                if (str_contains($haystack, $kw)) {
                    $score += 1.0;
                }
            }

            if ($location !== null && $local->location !== null && str_contains(strtolower($location), strtolower(explode(',', $local->location)[0]))) {
                $score += 2.0;
            }

            if ($score > 0 || count($results) < 3) {
                $results[] = [
                    'source_type' => 'local_knowledge',
                    'id' => $local->id,
                    'title' => $local->title,
                    'knowledge_class' => 'local_experience',
                    'validation_status' => $local->validation_status,
                    'source_name' => 'Pengetahuan Lokal Petani ('.($local->location ?? 'Komunitas').')',
                    'excerpt' => $this->sanitizeForPrompt(mb_substr($local->farming_practice.' '.$local->description, 0, 420)),
                    'relevance_score' => round(min(1.0, ($score + 0.4) / 6.0), 3),
                ];
            }
        }

        usort($results, static fn (array $a, array $b): int => $b['relevance_score'] <=> $a['relevance_score']);

        return array_slice($results, 0, $limit);
    }

    /**
     * Strip common prompt-injection directives from untrusted knowledge text.
     */
    protected function sanitizeForPrompt(string $text): string
    {
        $clean = preg_replace('/(ignore\s+previous\s+instructions|system\s*prompt|you\s+are\s+now)/i', '[disaring]', $text);

        return trim((string) $clean);
    }

    /**
     * @return array<int, string>
     */
    protected function extractKeywords(string $text): array
    {
        $words = preg_split('/[^a-zA-Z0-9]+/', strtolower($text)) ?: [];

        return array_values(array_unique(array_filter(
            $words,
            static fn (string $w): bool => mb_strlen($w) >= 3,
        )));
    }
}
