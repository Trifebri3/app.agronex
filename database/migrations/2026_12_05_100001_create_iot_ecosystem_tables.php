<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('device_types', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->string('name', 120);
            $table->string('code', 60)->unique();
            $table->string('category', 40)->default('sensor'); // sensor | actuator | controller
            $table->text('description')->nullable();
            $table->timestamps();
        });

        Schema::create('devices', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('farm_id')->constrained('farms')->cascadeOnDelete();
            $table->foreignUlid('plot_id')->nullable()->constrained('plots')->nullOnDelete();
            $table->foreignUlid('device_type_id')->constrained('device_types')->restrictOnDelete();
            $table->string('device_code', 80)->unique();
            $table->string('device_name', 140);
            $table->string('hardware_version', 40)->nullable();
            $table->string('firmware_version', 40)->nullable();
            $table->string('connectivity_type', 40)->default('wifi_mqtt'); // wifi_mqtt | lorawan | gsm | edge_sync
            $table->string('status', 30)->default('offline')->index(); // online | offline | warning | maintenance
            $table->timestamp('last_seen_at')->nullable()->index();
            $table->json('metadata')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['farm_id', 'status']);
        });

        Schema::create('device_credentials', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('device_id')->constrained('devices')->cascadeOnDelete();
            $table->string('credential_hash', 128)->unique();
            $table->string('credential_type', 40)->default('api_token');
            $table->timestamp('expires_at')->nullable();
            $table->timestamp('revoked_at')->nullable();
            $table->timestamps();

            $table->index(['device_id', 'revoked_at']);
        });

        Schema::create('sensor_parameters', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->string('code', 60)->unique();
            $table->string('name', 120);
            $table->string('unit', 32);
            $table->string('data_type', 30)->default('float');
            $table->decimal('min_normal', 10, 3)->nullable();
            $table->decimal('max_normal', 10, 3)->nullable();
            $table->text('description')->nullable();
            $table->timestamps();
        });

        Schema::create('device_raw_payloads', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('device_id')->constrained('devices')->cascadeOnDelete();
            $table->string('event_id', 100)->nullable()->unique();
            $table->json('payload');
            $table->timestamp('received_at')->useCurrent()->index();
            $table->string('processing_status', 30)->default('processed'); // processed | partial | failed
            $table->text('error_message')->nullable();
        });

        Schema::create('sensor_measurements', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('device_id')->constrained('devices')->cascadeOnDelete();
            $table->foreignUlid('parameter_id')->constrained('sensor_parameters')->restrictOnDelete();
            $table->foreignUlid('farm_id')->constrained('farms')->cascadeOnDelete();
            $table->foreignUlid('plot_id')->nullable()->constrained('plots')->nullOnDelete();
            $table->foreignUlid('raw_payload_id')->nullable()->constrained('device_raw_payloads')->nullOnDelete();
            $table->decimal('measured_value', 12, 4);
            $table->string('unit', 32);
            $table->timestamp('measured_at')->index();
            $table->timestamp('received_at')->useCurrent();
            $table->string('quality_status', 30)->default('valid'); // valid | warning | out_of_range | stale

            $table->index(['farm_id', 'parameter_id', 'measured_at'], 'sm_farm_param_time_idx');
            $table->index(['device_id', 'parameter_id', 'measured_at'], 'sm_dev_param_time_idx');
        });

        Schema::create('device_commands', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('device_id')->constrained('devices')->cascadeOnDelete();
            $table->foreignUlid('farm_id')->constrained('farms')->cascadeOnDelete();
            $table->string('command_type', 60); // start_irrigation | stop_irrigation | start_fertigation | emergency_stop | reboot
            $table->json('parameters')->nullable();
            $table->foreignUlid('requested_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('status', 30)->default('queued')->index(); // queued | sent | acknowledged | executed | failed | timed_out | cancelled
            $table->timestamp('requested_at')->useCurrent();
            $table->timestamp('acknowledged_at')->nullable();
            $table->timestamp('executed_at')->nullable();
            $table->json('result')->nullable();
            $table->timestamps();
        });

        Schema::create('device_health_logs', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('device_id')->constrained('devices')->cascadeOnDelete();
            $table->decimal('battery_level', 5, 2)->nullable();
            $table->integer('signal_strength')->nullable();
            $table->unsignedBigInteger('uptime_seconds')->nullable();
            $table->string('health_status', 30)->default('healthy');
            $table->timestamp('recorded_at')->useCurrent()->index();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('device_health_logs');
        Schema::dropIfExists('device_commands');
        Schema::dropIfExists('sensor_measurements');
        Schema::dropIfExists('device_raw_payloads');
        Schema::dropIfExists('sensor_parameters');
        Schema::dropIfExists('device_credentials');
        Schema::dropIfExists('devices');
        Schema::dropIfExists('device_types');
    }
};
