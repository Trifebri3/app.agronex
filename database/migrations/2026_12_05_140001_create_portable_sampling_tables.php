<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('portable_sampling_sessions', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('farm_id')->constrained('farms')->cascadeOnDelete();
            $table->foreignUlid('plot_id')->nullable()->constrained('plots')->nullOnDelete();
            $table->foreignUlid('created_by')->constrained('users')->cascadeOnDelete();
            $table->string('sensor_domain', 20)->index(); // soil | water | environment
            $table->string('title', 160);
            $table->string('sampling_pattern', 30)->default('grid_25'); // w_5 | grid_9 | grid_16 | grid_25
            $table->unsignedInteger('target_points')->default(25);
            $table->unsignedInteger('recorded_points')->default(0);
            $table->string('crop_name', 100)->nullable();
            $table->unsignedInteger('plant_age_days')->nullable();
            $table->string('status', 20)->default('in_progress')->index(); // in_progress | completed
            $table->json('summary_stats')->nullable();
            $table->json('action_plan')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['farm_id', 'sensor_domain', 'created_at'], 'pss_farm_domain_created_idx');
        });

        Schema::create('portable_sampling_points', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('session_id')->constrained('portable_sampling_sessions')->cascadeOnDelete();
            $table->unsignedInteger('point_number');
            $table->string('point_label', 20); // T1..T25
            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();
            $table->decimal('rel_x', 5, 2)->default(50); // 0..100% inside plot bounding view
            $table->decimal('rel_y', 5, 2)->default(50); // 0..100% inside plot bounding view
            $table->json('readings')->nullable(); // soil: moisture, ph, ec, temp, n, p, k | water: ph, ec, temp, do | env: air_temp, air_humidity, light
            $table->string('condition_flag', 20)->default('pending')->index(); // pending | optimal | warning | critical
            $table->text('notes')->nullable();
            $table->timestamp('measured_at')->nullable();
            $table->timestamps();

            $table->unique(['session_id', 'point_number'], 'psp_session_point_uniq');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('portable_sampling_points');
        Schema::dropIfExists('portable_sampling_sessions');
    }
};
