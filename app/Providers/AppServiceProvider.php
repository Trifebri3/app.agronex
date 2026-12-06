<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        $caBundle = realpath(storage_path('certs/cacert.pem'));
        $curlCa = trim((string) ini_get('curl.cainfo'));
        $opensslCa = trim((string) ini_get('openssl.cafile'));
        $hasValidSystemCa = ($curlCa !== '' && is_file($curlCa)) || ($opensslCa !== '' && is_file($opensslCa));

        if (! $hasValidSystemCa && is_string($caBundle) && is_file($caBundle)) {
            Http::globalOptions(['verify' => $caBundle]);
        }

        RateLimiter::for('auth', function (Request $request): Limit {
            return Limit::perMinute(10)->by($request->ip() ?: 'global');
        });

        RateLimiter::for('api', function (Request $request): Limit {
            return Limit::perMinute(120)->by($request->user()?->id ?: $request->ip());
        });
    }
}
