<?php

namespace App\Services\AI\Providers;

use Illuminate\Support\Facades\Http;
use RuntimeException;

class GeminiProvider implements LLMProviderInterface
{
    public function providerCode(): string
    {
        return 'GEMINI';
    }

    public function modelName(): string
    {
        return (string) config('services.gemini.model', 'gemini-2.5-flash');
    }

    public function isAvailable(): bool
    {
        return filled(config('services.gemini.api_key'));
    }

    /**
     * @return array<int, string>
     */
    public function capabilities(): array
    {
        return ['text', 'structured_json', 'vision'];
    }

    /**
     * @param  array<int, array{role: string, content: string}>  $messages
     * @return array{text: string, usage: array<string, mixed>, latency_ms: int}
     */
    public function generateText(string $systemPrompt, array $messages): array
    {
        $this->ensureConfigured();

        $contents = [];
        foreach ($messages as $msg) {
            $contents[] = [
                'role' => $msg['role'] === 'assistant' ? 'model' : 'user',
                'parts' => [['text' => $msg['content']]],
            ];
        }

        $payload = [
            'systemInstruction' => [
                'parts' => [['text' => $systemPrompt]],
            ],
            'contents' => $contents,
            'generationConfig' => [
                'temperature' => 0.3,
                'maxOutputTokens' => 2048,
            ],
        ];

        $result = $this->postToGemini($payload);

        return [
            'text' => $result['text'],
            'usage' => $result['usage'],
            'latency_ms' => $result['latency_ms'],
        ];
    }

    /**
     * @return array{json: array<string, mixed>, raw_text: string, usage: array<string, mixed>, latency_ms: int}
     */
    public function generateStructured(string $systemPrompt, string $userPrompt): array
    {
        $this->ensureConfigured();

        $payload = [
            'systemInstruction' => [
                'parts' => [['text' => $systemPrompt]],
            ],
            'contents' => [
                [
                    'role' => 'user',
                    'parts' => [['text' => $userPrompt]],
                ],
            ],
            'generationConfig' => [
                'temperature' => 0.2,
                'responseMimeType' => 'application/json',
                'maxOutputTokens' => 3072,
            ],
        ];

        $result = $this->postToGemini($payload);
        $decoded = $this->decodeJsonStrict($result['text']);

        return [
            'json' => $decoded,
            'raw_text' => $result['text'],
            'usage' => $result['usage'],
            'latency_ms' => $result['latency_ms'],
        ];
    }

    /**
     * @return array{json: array<string, mixed>, raw_text: string, usage: array<string, mixed>, latency_ms: int}
     */
    public function analyzeImage(string $systemPrompt, string $userPrompt, string $base64Data, string $mimeType): array
    {
        $this->ensureConfigured();

        $payload = [
            'systemInstruction' => [
                'parts' => [['text' => $systemPrompt]],
            ],
            'contents' => [
                [
                    'role' => 'user',
                    'parts' => [
                        ['text' => $userPrompt],
                        [
                            'inline_data' => [
                                'mime_type' => $mimeType,
                                'data' => $base64Data,
                            ],
                        ],
                    ],
                ],
            ],
            'generationConfig' => [
                'temperature' => 0.2,
                'responseMimeType' => 'application/json',
                'maxOutputTokens' => 2560,
            ],
        ];

        $result = $this->postToGemini($payload);
        $decoded = $this->decodeJsonStrict($result['text']);

        return [
            'json' => $decoded,
            'raw_text' => $result['text'],
            'usage' => $result['usage'],
            'latency_ms' => $result['latency_ms'],
        ];
    }

    protected function ensureConfigured(): void
    {
        if (! $this->isAvailable()) {
            throw new RuntimeException(
                'GEMINI_API_KEY belum dikonfigurasi pada file .env server. Isi kunci API Gemini server-side untuk mengaktifkan Chatbot AI, Diagnosa Kamera, dan Rekomendasi ACRE secara langsung.'
            );
        }
    }

    /**
     * @param  array<string, mixed>  $payload
     * @return array{text: string, usage: array<string, mixed>, latency_ms: int}
     */
    protected function postToGemini(array $payload): array
    {
        $apiKey = (string) config('services.gemini.api_key');
        $baseUrl = rtrim((string) config('services.gemini.base_url', 'https://generativelanguage.googleapis.com/v1beta'), '/');
        $model = $this->modelName();
        $url = "{$baseUrl}/models/{$model}:generateContent?key={$apiKey}";

        $started = microtime(true);

        $response = Http::timeout(45)
            ->acceptJson()
            ->post($url, $payload);

        $latencyMs = (int) round((microtime(true) - $started) * 1000);

        if (! $response->successful()) {
            $errMsg = $response->json('error.message') ?? 'Penyedia AI Gemini mengembalikan kesalahan HTTP '.$response->status();
            throw new RuntimeException('Permintaan ke Gemini API gagal: '.$errMsg);
        }

        $text = (string) ($response->json('candidates.0.content.parts.0.text') ?? '');
        if (trim($text) === '') {
            throw new RuntimeException('Model AI tidak mengembalikan konten jawaban.');
        }

        return [
            'text' => $text,
            'usage' => is_array($response->json('usageMetadata')) ? $response->json('usageMetadata') : [],
            'latency_ms' => $latencyMs,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    protected function decodeJsonStrict(string $rawText): array
    {
        $cleaned = trim($rawText);
        $cleaned = preg_replace('/^```(?:json)?\s*/i', '', $cleaned) ?? $cleaned;
        $cleaned = preg_replace('/\s*```$/', '', $cleaned) ?? $cleaned;

        $decoded = json_decode(trim($cleaned), true);
        if (! is_array($decoded)) {
            throw new RuntimeException('Output terstruktur dari AI tidak valid terhadap format JSON yang disyaratkan.');
        }

        return $decoded;
    }
}
