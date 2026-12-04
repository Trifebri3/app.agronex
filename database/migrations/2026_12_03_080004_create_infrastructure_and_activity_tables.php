<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('media_files', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignUlid('farm_id')->nullable()->constrained('farms')->nullOnDelete();
            $table->string('file_name');
            $table->string('storage_disk', 40)->default('public');
            $table->string('storage_path');
            $table->string('mime_type', 120);
            $table->unsignedBigInteger('file_size');
            $table->json('metadata')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['farm_id', 'user_id']);
        });

        Schema::create('farm_activities', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->string('client_uuid', 64)->nullable()->unique();
            $table->foreignUlid('farm_id')->constrained('farms')->cascadeOnDelete();
            $table->foreignUlid('plot_id')->nullable()->constrained('plots')->nullOnDelete();
            $table->foreignUlid('bed_id')->nullable()->constrained('beds')->nullOnDelete();
            $table->foreignUlid('crop_cycle_id')->nullable()->constrained('crop_cycles')->nullOnDelete();
            $table->foreignUlid('user_id')->constrained('users')->restrictOnDelete();
            $table->string('activity_type', 50)->index();
            $table->date('activity_date')->index();
            $table->text('description');
            $table->json('input_details')->nullable();
            $table->decimal('quantity', 12, 3)->nullable();
            $table->string('unit', 32)->nullable();
            $table->foreignUlid('evidence_media_id')->nullable()->constrained('media_files')->nullOnDelete();
            $table->boolean('recorded_offline')->default(false);
            $table->timestamp('synced_at')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['farm_id', 'activity_date']);
        });

        Schema::create('crop_observations', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->string('client_uuid', 64)->nullable()->unique();
            $table->foreignUlid('crop_cycle_id')->constrained('crop_cycles')->cascadeOnDelete();
            $table->date('observation_date')->index();
            $table->unsignedSmallInteger('plant_age_days');
            $table->string('observed_stage', 40);
            $table->string('plant_condition', 40)->default('healthy');
            $table->json('symptoms')->nullable();
            $table->text('notes')->nullable();
            $table->foreignUlid('created_by')->constrained('users')->restrictOnDelete();
            $table->boolean('recorded_offline')->default(false);
            $table->timestamp('synced_at')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['crop_cycle_id', 'observation_date']);
        });

        Schema::create('crop_photos', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('crop_cycle_id')->constrained('crop_cycles')->cascadeOnDelete();
            $table->foreignUlid('observation_id')->nullable()->constrained('crop_observations')->nullOnDelete();
            $table->foreignUlid('media_id')->constrained('media_files')->cascadeOnDelete();
            $table->string('image_type', 40)->default('general');
            $table->timestamp('captured_at')->useCurrent();
            $table->json('metadata')->nullable();
            $table->timestamps();

            $table->index(['crop_cycle_id', 'captured_at']);
        });

        Schema::create('audit_logs', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignUlid('organization_id')->nullable()->constrained('organizations')->nullOnDelete();
            $table->foreignUlid('farm_id')->nullable()->constrained('farms')->nullOnDelete();
            $table->string('action', 100)->index();
            $table->string('entity_type', 80)->index();
            $table->ulid('entity_id')->nullable()->index();
            $table->string('ip_address', 45)->nullable();
            $table->json('metadata')->nullable();
            $table->timestamp('created_at')->useCurrent()->index();
        });

        Schema::create('notifications', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('type', 80)->index();
            $table->string('title');
            $table->text('message');
            $table->json('data')->nullable();
            $table->timestamp('read_at')->nullable();
            $table->timestamp('created_at')->useCurrent();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('notifications');
        Schema::dropIfExists('audit_logs');
        Schema::dropIfExists('crop_photos');
        Schema::dropIfExists('crop_observations');
        Schema::dropIfExists('farm_activities');
        Schema::dropIfExists('media_files');
    }
};
