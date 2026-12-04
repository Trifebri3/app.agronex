<?php

use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\CropController;
use App\Http\Controllers\Api\V1\CropCycleController;
use App\Http\Controllers\Api\V1\DashboardController;
use App\Http\Controllers\Api\V1\FarmController;
use App\Http\Controllers\Api\V1\OfflineSyncController;
use App\Http\Controllers\Api\V1\OrganizationController;
use App\Http\Controllers\Api\V1\PlotController;
use App\Http\Controllers\Api\V1\RoleController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function (): void {
    Route::middleware('throttle:auth')->prefix('auth')->group(function (): void {
        Route::post('/register', [AuthController::class, 'register']);
        Route::post('/login', [AuthController::class, 'login']);
    });

    Route::middleware(['auth:sanctum', 'throttle:api'])->group(function (): void {
        // Authentication & Profile
        Route::post('/auth/logout', [AuthController::class, 'logout']);
        Route::get('/auth/me', [AuthController::class, 'me']);
        Route::put('/auth/profile', [AuthController::class, 'updateProfile']);

        // Dashboard
        Route::get('/dashboard/summary', [DashboardController::class, 'summary']);

        // Roles & Permissions
        Route::get('/roles', [RoleController::class, 'index']);

        // Organizations
        Route::get('/organizations', [OrganizationController::class, 'index']);
        Route::post('/organizations', [OrganizationController::class, 'store']);
        Route::get('/organizations/{organization}', [OrganizationController::class, 'show']);
        Route::put('/organizations/{organization}', [OrganizationController::class, 'update']);
        Route::post('/organizations/{organization}/members', [OrganizationController::class, 'addMember']);
        Route::delete('/organizations/{organization}/members/{member}', [OrganizationController::class, 'removeMember']);

        // Farms
        Route::get('/farms', [FarmController::class, 'index']);
        Route::post('/farms', [FarmController::class, 'store']);
        Route::get('/farms/{farm}', [FarmController::class, 'show']);
        Route::put('/farms/{farm}', [FarmController::class, 'update']);
        Route::delete('/farms/{farm}', [FarmController::class, 'destroy']);
        Route::get('/farms/{farm}/members', [FarmController::class, 'members']);
        Route::post('/farms/{farm}/members', [FarmController::class, 'addMember']);
        Route::delete('/farms/{farm}/members/{member}', [FarmController::class, 'removeMember']);
        Route::get('/farms/{farm}/activities', [FarmController::class, 'activities']);
        Route::post('/farms/{farm}/activities', [FarmController::class, 'storeActivity']);
        Route::get('/farms/{farm}/audit-logs', [FarmController::class, 'auditLogs']);

        // Plots & Beds
        Route::get('/farms/{farm}/plots', [PlotController::class, 'index']);
        Route::post('/farms/{farm}/plots', [PlotController::class, 'store']);
        Route::get('/plots/{plot}', [PlotController::class, 'show']);
        Route::put('/plots/{plot}', [PlotController::class, 'update']);
        Route::delete('/plots/{plot}', [PlotController::class, 'destroy']);
        Route::get('/plots/{plot}/beds', [PlotController::class, 'beds']);
        Route::post('/plots/{plot}/beds', [PlotController::class, 'storeBed']);
        Route::put('/beds/{bed}', [PlotController::class, 'updateBed']);
        Route::delete('/beds/{bed}', [PlotController::class, 'destroyBed']);

        // Crops & Varieties
        Route::get('/crops', [CropController::class, 'index']);
        Route::post('/crops', [CropController::class, 'store']);
        Route::get('/crops/{crop}/varieties', [CropController::class, 'varieties']);
        Route::post('/crops/{crop}/varieties', [CropController::class, 'storeVariety']);

        // Crop Cycles, Observations & Photos
        Route::get('/crop-cycles', [CropCycleController::class, 'index']);
        Route::get('/farms/{farm}/crop-cycles', [CropCycleController::class, 'indexByFarm']);
        Route::post('/crop-cycles', [CropCycleController::class, 'store']);
        Route::get('/crop-cycles/{cropCycle}', [CropCycleController::class, 'show']);
        Route::put('/crop-cycles/{cropCycle}', [CropCycleController::class, 'update']);
        Route::delete('/crop-cycles/{cropCycle}', [CropCycleController::class, 'destroy']);
        Route::get('/crop-cycles/{cropCycle}/observations', [CropCycleController::class, 'observations']);
        Route::post('/crop-cycles/{cropCycle}/observations', [CropCycleController::class, 'storeObservation']);
        Route::get('/crop-cycles/{cropCycle}/photos', [CropCycleController::class, 'photos']);
        Route::post('/crop-cycles/{cropCycle}/photos', [CropCycleController::class, 'storePhoto']);

        // Offline PWA Batch Synchronization
        Route::post('/sync/batch', [OfflineSyncController::class, 'syncBatch']);
    });
});
