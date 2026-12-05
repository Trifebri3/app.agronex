<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('irrigation_systems', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('farm_id')->constrained('farms')->cascadeOnDelete();
            $table->foreignUlid('plot_id')->nullable()->constrained('plots')->nullOnDelete();
            $table->foreignUlid('device_id')->nullable()->constrained('devices')->nullOnDelete();
            $table->string('name', 140);
            $table->string('irrigation_type', 50)->default('drip_irrigation'); // drip_irrigation | sprinkler | fertigation_mixer | smart_pump
            $table->string('status', 30)->default('standby')->index(); // standby | running | paused | fault | maintenance
            $table->unsignedInteger('max_duration_seconds')->default(1800); // fail-safe safety limit
            $table->boolean('manual_override_enabled')->default(true);
            $table->json('safety_limits')->nullable();
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('irrigation_zones', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('irrigation_system_id')->constrained('irrigation_systems')->cascadeOnDelete();
            $table->string('name', 120);
            $table->foreignUlid('valve_device_id')->nullable()->constrained('devices')->nullOnDelete();
            $table->decimal('area', 10, 2)->nullable();
            $table->foreignUlid('crop_cycle_id')->nullable()->constrained('crop_cycles')->nullOnDelete();
            $table->string('status', 30)->default('idle'); // idle | watering | fertigating
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('irrigation_schedules', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('zone_id')->constrained('irrigation_zones')->cascadeOnDelete();
            $table->string('name', 140);
            $table->string('schedule_type', 40)->default('time_based'); // time_based | sensor_threshold | fertigation_mix
            $table->string('start_time', 10)->nullable(); // HH:MM
            $table->json('days_of_week')->nullable();
            $table->unsignedInteger('duration_seconds')->default(600);
            $table->boolean('enabled')->default(true);
            $table->json('conditions')->nullable(); // e.g., { parameter: 'soil_moisture', operator: '<', threshold: 35 }
            $table->json('fertigation_recipe')->nullable(); // e.g., { target_ec: 1.8, target_ph: 6.2, mix_a_ml: 250, mix_b_ml: 250 }
            $table->timestamps();
        });

        Schema::create('irrigation_events', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('zone_id')->constrained('irrigation_zones')->cascadeOnDelete();
            $table->foreignUlid('device_command_id')->nullable()->constrained('device_commands')->nullOnDelete();
            $table->string('triggered_by', 40)->default('manual'); // manual | schedule | sensor_rule | emergency_stop
            $table->foreignUlid('triggered_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('action_mode', 40)->default('irrigation'); // irrigation | fertigation
            $table->timestamp('start_time')->useCurrent();
            $table->timestamp('end_time')->nullable();
            $table->unsignedInteger('planned_duration_seconds')->nullable();
            $table->decimal('water_volume_liters', 10, 2)->nullable();
            $table->json('fertigation_details')->nullable();
            $table->string('status', 30)->default('running'); // running | completed | stopped | failed
            $table->text('notes')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('irrigation_events');
        Schema::dropIfExists('irrigation_schedules');
        Schema::dropIfExists('irrigation_zones');
        Schema::dropIfExists('irrigation_systems');
    }
};
