<?php

namespace App\Services\AI\Providers;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use RuntimeException;

class GeminiProvider implements LLMProviderInterface
{
    /** @var array<int, string> */
    protected const FALLBACK_MODELS = [
        'gemini-3.5-flash-lite',
        'gemini-2.5-flash',
        'gemini-2.5-flash-lite',
        'gemini-2.0-flash',
    ];

    public function providerCode(): string
    {
        return 'GEMINI';
    }

    public function modelName(): string
    {
        return (string) config('services.gemini.model', 'gemini-3.5-flash-lite');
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
                'Layanan TERRA AI Online belum aktif pada konfigurasi server. Hubungi administrator sistem untuk mengaktifkan koneksi AI Online.'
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
        $candidates = array_values(array_unique(array_merge([$this->modelName()], self::FALLBACK_MODELS)));

        $lastError = 'Layanan AI Online sedang tidak dapat dijangkau.';

        foreach ($candidates as $index => $model) {
            $url = "{$baseUrl}/models/{$model}:generateContent?key={$apiKey}";
            $started = microtime(true);

            try {
                $response = Http::connectTimeout(8)
                    ->timeout(25)
                    ->acceptJson()
                    ->post($url, $payload);
            } catch (ConnectionException $e) {
                $lastError = $e->getMessage();

                Log::warning('TERRA AI Online connection error', [
                    'model' => $model,
                    'message' => $lastError,
                ]);

                if ($index === count($candidates) - 1) {
                    break;
                }

                continue;
            }

            $latencyMs = (int) round((microtime(true) - $started) * 1000);

            if ($response->successful()) {
                $text = (string) ($response->json('candidates.0.content.parts.0.text') ?? '');
                if (trim($text) === '') {
                    throw new RuntimeException('Layanan TERRA AI tidak mengembalikan konten jawaban. Silakan coba ulangi pertanyaan.');
                }

                return [
                    'text' => $text,
                    'usage' => is_array($response->json('usageMetadata')) ? $response->json('usageMetadata') : [],
                    'latency_ms' => $latencyMs,
                ];
            }

            $errMsg = (string) ($response->json('error.message') ?? 'HTTP '.$response->status());
            $lastError = $errMsg;

            Log::warning('TERRA AI Online upstream error', [
                'model' => $model,
                'status' => $response->status(),
                'message' => $errMsg,
            ]);

            $isRetryableWithFallback = in_array($response->status(), [404, 429, 500, 502, 503, 504], true)
                || str_contains(strtolower($errMsg), 'no longer available')
                || str_contains(strtolower($errMsg), 'not found')
                || str_contains(strtolower($errMsg), 'deprecated')
                || str_contains(strtolower($errMsg), 'overloaded')
                || str_contains(strtolower($errMsg), 'quota');

            if (! $isRetryableWithFallback || $index === count($candidates) - 1) {
                break;
            }
        }

        throw new RuntimeException('Layanan TERRA AI Online sementara mengalami gangguan: '.$lastError);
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
