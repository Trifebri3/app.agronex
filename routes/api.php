<?php

use App\Http\Controllers\Api\V1\AiController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\AutomationController;
use App\Http\Controllers\Api\V1\CropController;
use App\Http\Controllers\Api\V1\CropCycleController;
use App\Http\Controllers\Api\V1\DashboardController;
use App\Http\Controllers\Api\V1\EducationController;
use App\Http\Controllers\Api\V1\FarmController;
use App\Http\Controllers\Api\V1\FarmFinanceController;
use App\Http\Controllers\Api\V1\FieldDecisionController;
use App\Http\Controllers\Api\V1\GoogleAuthController;
use App\Http\Controllers\Api\V1\IoTController;
use App\Http\Controllers\Api\V1\KnowledgeController;
use App\Http\Controllers\Api\V1\MentoringController;
use App\Http\Controllers\Api\V1\NotificationChannelController;
use App\Http\Controllers\Api\V1\OfflineSyncController;
use App\Http\Controllers\Api\V1\OrganizationController;
use App\Http\Controllers\Api\V1\PlotController;
use App\Http\Controllers\Api\V1\RoleController;
use Illuminate\Support\Facades\Route;

// Fonnte WhatsApp Chatbot Webhook (allows both GET verification & POST incoming messages)
Route::match(['get', 'post'], '/webhook/fonnte', [NotificationChannelController::class, 'fonnteWebhook']);

Route::prefix('v1')->group(function (): void {
    Route::match(['get', 'post'], '/webhooks/fonnte', [NotificationChannelController::class, 'fonnteWebhook']);
    Route::middleware('throttle:auth')->prefix('auth')->group(function (): void {
        Route::post('/register', [AuthController::class, 'register']);
        Route::post('/login', [AuthController::class, 'login']);
        Route::post('/showcase-bypass', [AuthController::class, 'showcaseBypass']);
        Route::get('/google/status', [GoogleAuthController::class, 'status']);
        Route::get('/google/redirect', [GoogleAuthController::class, 'redirect']);
        Route::get('/google/callback', [GoogleAuthController::class, 'callback']);
    });

    // Device-authenticated IoT Telemetry Ingestion (ESP32 / MQTT / Edge Gateway)
    Route::post('/iot/v1/telemetry', [IoTController::class, 'ingestTelemetry']);
    Route::post('/iot/devices/{deviceCode}/ingest', [IoTController::class, 'ingestByDeviceCode']);
    Route::get('/iot/devices/{deviceCode}/latest', [IoTController::class, 'latestByDeviceCode']);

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
        Route::get('/farms/{farm}/transactions', [FarmFinanceController::class, 'index']);
        Route::post('/farms/{farm}/transactions', [FarmFinanceController::class, 'store']);
        Route::get('/farms/{farm}/finance/analytics', [FarmFinanceController::class, 'analytics']);
        Route::delete('/farm-transactions/{transaction}', [FarmFinanceController::class, 'destroy']);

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

        // IoT Devices & Sensor Monitoring
        Route::get('/iot/catalog', [IoTController::class, 'catalog']);
        Route::get('/devices', [IoTController::class, 'devices']);
        Route::post('/devices', [IoTController::class, 'storeDevice']);
        Route::post('/devices/{device}/credentials/rotate', [IoTController::class, 'rotateCredential']);
        Route::get('/devices/{device}/health', [IoTController::class, 'health']);
        Route::get('/devices/{device}/measurements', [IoTController::class, 'deviceMeasurements']);
        Route::get('/devices/{device}/records', [IoTController::class, 'deviceRecords']);
        Route::get('/devices/{device}/export', [IoTController::class, 'exportDeviceData']);
        Route::get('/farms/{farm}/measurements', [IoTController::class, 'farmMeasurements']);

        // Smart Irrigation & Fertigation Automation
        Route::get('/automation/systems', [AutomationController::class, 'systems']);
        Route::post('/automation/systems', [AutomationController::class, 'storeSystem']);
        Route::post('/automation/systems/{system}/zones', [AutomationController::class, 'storeZone']);
        Route::post('/automation/zones/{zone}/schedules', [AutomationController::class, 'storeSchedule']);
        Route::put('/automation/schedules/{schedule}/toggle', [AutomationController::class, 'toggleSchedule']);
        Route::post('/automation/zones/{zone}/trigger', [AutomationController::class, 'triggerZone']);
        Route::post('/automation/zones/{zone}/stop', [AutomationController::class, 'stopZone']);
        Route::get('/automation/events', [AutomationController::class, 'events']);

        // Hybrid Knowledge Repository
        Route::get('/knowledge', [KnowledgeController::class, 'index']);
        Route::post('/knowledge', [KnowledgeController::class, 'storeDocument']);
        Route::post('/knowledge/local', [KnowledgeController::class, 'storeLocalKnowledge']);
        Route::post('/knowledge/{document}/approve', [KnowledgeController::class, 'approve']);

        // Multi-LLM AI Assistant, Camera Diagnosis & ACRE Recommendations
        Route::get('/ai/status', [AiController::class, 'status']);
        Route::get('/ai/context-preview', [AiController::class, 'contextPreview']);
        Route::get('/ai/conversations', [AiController::class, 'conversations']);
        Route::get('/ai/conversations/{conversation}', [AiController::class, 'showConversation']);
        Route::post('/ai/chat', [AiController::class, 'chat']);
        Route::post('/ai/analyze-image', [AiController::class, 'analyzeImage']);
        Route::get('/ai/recommendations', [AiController::class, 'recommendations']);
        Route::post('/ai/recommendations', [AiController::class, 'generateRecommendation']);
        Route::post('/ai/recommendations/{recommendation}/feedback', [AiController::class, 'submitFeedback']);

        // Pendampingan & Konsultasi Tim Ahli (Auto-Scheduling)
        Route::get('/mentoring/experts', [MentoringController::class, 'experts']);
        Route::get('/mentoring/requests', [MentoringController::class, 'index']);
        Route::post('/mentoring/requests', [MentoringController::class, 'store']);
        Route::put('/mentoring/requests/{mentoringRequest}/status', [MentoringController::class, 'updateStatus']);

        // Pusat Edukasi, Seminar, Pelatihan & Materi
        Route::get('/education/events', [EducationController::class, 'events']);
        Route::post('/education/events/{event}/enroll', [EducationController::class, 'enroll']);
        Route::get('/education/materials', [EducationController::class, 'materials']);
        Route::get('/education/materials/{material}', [EducationController::class, 'showMaterial']);
        Route::post('/education/materials', [EducationController::class, 'storeMaterial']);

        // Notifikasi Email & WhatsApp (Fonnte) + Laporan Harian
        Route::get('/notifications/preferences', [NotificationChannelController::class, 'preferences']);
        Route::put('/notifications/preferences', [NotificationChannelController::class, 'updatePreferences']);
        Route::post('/notifications/daily-report/send', [NotificationChannelController::class, 'sendDailyReport']);
        Route::post('/notifications/test', [NotificationChannelController::class, 'sendTest']);
        Route::post('/notifications/whatsapp-bot/simulate', [NotificationChannelController::class, 'simulateWhatsAppBot']);

        // Keputusan Cepat Kebun & Survei Sensor Portable per-Titik (Soil / Water / Environment)
        Route::post('/field-decision/quick', [FieldDecisionController::class, 'quickEvaluate']);
        Route::get('/portable-sampling/sessions', [FieldDecisionController::class, 'sessions']);
        Route::post('/portable-sampling/sessions', [FieldDecisionController::class, 'createSession']);
        Route::post('/portable-sampling/points/{point}', [FieldDecisionController::class, 'recordPoint']);
        Route::post('/portable-sampling/sessions/{session}/batch', [FieldDecisionController::class, 'batchRecordPoints']);
    });
});
