<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Services\IAM\GoogleOAuthService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use RuntimeException;

class GoogleAuthController extends Controller
{
    public function __construct(public GoogleOAuthService $googleOAuth) {}

    public function status(Request $request): JsonResponse
    {
        return response()->json([
            'data' => [
                'enabled' => $this->googleOAuth->isConfigured(),
                'redirect_uri' => $this->googleOAuth->resolveRedirectUri($request),
            ],
        ]);
    }

    public function redirect(Request $request): RedirectResponse|JsonResponse
    {
        if (! $this->googleOAuth->isConfigured()) {
            $message = 'Masuk dengan Google belum aktif. Silakan isi GOOGLE_CLIENT_ID dan GOOGLE_CLIENT_SECRET pada file .env terlebih dahulu.';

            if ($request->expectsJson()) {
                return response()->json(['message' => $message], 503);
            }

            return redirect('/login?google_error='.rawurlencode($message));
        }

        return redirect()->away($this->googleOAuth->buildAuthorizationUrl($request));
    }

    public function callback(Request $request): RedirectResponse
    {
        if ($request->filled('error')) {
            return redirect('/login?google_error='.rawurlencode('Proses masuk dengan Google dibatalkan.'));
        }

        $code = trim((string) $request->query('code', ''));
        $state = trim((string) $request->query('state', ''));

        if ($code === '' || $state === '') {
            return redirect('/login?google_error='.rawurlencode('Respons dari Google tidak lengkap. Silakan coba lagi.'));
        }

        try {
            $result = $this->googleOAuth->handleCallback($code, $state, $request);

            return redirect('/auth/google/callback#token='.rawurlencode($result['token']));
        } catch (RuntimeException $e) {
            return redirect('/login?google_error='.rawurlencode($e->getMessage()));
        }
    }
}
