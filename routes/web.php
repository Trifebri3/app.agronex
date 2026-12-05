<?php

use Illuminate\Http\Response;
use Illuminate\Support\Facades\Route;

Route::get('/{any?}', function (): Response {
    return response()
        ->view('app')
        ->header('Cache-Control', 'no-cache, no-store, must-revalidate')
        ->header('Pragma', 'no-cache')
        ->header('Expires', '0');
})->where('any', '^(?!api|up|storage).*$');
