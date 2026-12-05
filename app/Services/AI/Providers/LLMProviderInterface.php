<?php

namespace App\Services\AI\Providers;

interface LLMProviderInterface
{
    public function providerCode(): string;

    public function modelName(): string;

    public function isAvailable(): bool;

    /**
     * @return array<int, string>
     */
    public function capabilities(): array;

    /**
     * Generate a grounded text response.
     *
     * @param  array<int, array{role: string, content: string}>  $messages
     * @return array{text: string, usage: array<string, mixed>, latency_ms: int}
     */
    public function generateText(string $systemPrompt, array $messages): array;

    /**
     * Generate a strict JSON structured response.
     *
     * @return array{json: array<string, mixed>, raw_text: string, usage: array<string, mixed>, latency_ms: int}
     */
    public function generateStructured(string $systemPrompt, string $userPrompt): array;

    /**
     * Analyze a plant or field image with multimodal vision reasoning.
     *
     * @return array{json: array<string, mixed>, raw_text: string, usage: array<string, mixed>, latency_ms: int}
     */
    public function analyzeImage(string $systemPrompt, string $userPrompt, string $base64Data, string $mimeType): array;
}
