<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('experts', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->string('name', 140);
            $table->string('title', 160);
            $table->string('specialty', 80)->index(); // agronomy, pest_disease, iot_automation, regenerative_soil, farm_finance
            $table->text('bio')->nullable();
            $table->json('service_modes'); // ['field_visit', 'online']
            $table->string('region', 120)->nullable();
            $table->json('available_days'); // [1,2,3,4,5,6] (ISO day of week)
            $table->json('available_hours'); // ['09:00','11:00','14:00','16:00']
            $table->decimal('rating', 3, 2)->default(4.90);
            $table->unsignedInteger('completed_sessions_count')->default(0);
            $table->string('status', 20)->default('active')->index();
            $table->timestamps();
        });

        Schema::create('mentoring_requests', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->string('ticket_code', 40)->unique();
            $table->foreignUlid('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignUlid('farm_id')->nullable()->constrained('farms')->nullOnDelete();
            $table->foreignUlid('crop_cycle_id')->nullable()->constrained('crop_cycles')->nullOnDelete();
            $table->foreignUlid('expert_id')->nullable()->constrained('experts')->nullOnDelete();
            $table->string('service_mode', 20)->index(); // field_visit | online
            $table->string('topic_category', 60)->index();
            $table->string('title', 180);
            $table->text('description');
            $table->date('preferred_date')->nullable();
            $table->timestamp('scheduled_at')->nullable()->index();
            $table->unsignedInteger('duration_minutes')->default(60);
            $table->string('meeting_link', 255)->nullable();
            $table->string('location_address', 255)->nullable();
            $table->string('status', 20)->default('scheduled')->index(); // scheduled, in_progress, completed, cancelled
            $table->boolean('auto_scheduled')->default(true);
            $table->text('expert_notes')->nullable();
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('education_events', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->string('title', 200);
            $table->string('event_type', 30)->index(); // seminar, training, field_school, webinar
            $table->string('delivery_mode', 20)->default('online'); // online, offline, hybrid
            $table->string('speaker_name', 140);
            $table->string('speaker_title', 160)->nullable();
            $table->text('summary');
            $table->text('syllabus')->nullable();
            $table->timestamp('starts_at')->index();
            $table->timestamp('ends_at')->nullable();
            $table->string('location_or_link', 255)->nullable();
            $table->unsignedInteger('capacity')->default(100);
            $table->unsignedInteger('enrolled_count')->default(0);
            $table->boolean('is_free')->default(true);
            $table->decimal('price_idr', 12, 2)->default(0);
            $table->string('status', 20)->default('upcoming')->index();
            $table->timestamps();
        });

        Schema::create('education_enrollments', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('event_id')->constrained('education_events')->cascadeOnDelete();
            $table->foreignUlid('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('status', 20)->default('registered');
            $table->timestamp('registered_at');
            $table->timestamps();

            $table->unique(['event_id', 'user_id']);
        });

        Schema::create('education_materials', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->string('title', 200);
            $table->string('material_type', 30)->index(); // article, module, video_guide, sop_sheet
            $table->string('category', 60)->index(); // budidaya, iot_otomasi, regeneratif, hama_penyakit, bisnis_tani
            $table->text('summary');
            $table->longText('content');
            $table->string('author_name', 140);
            $table->unsignedInteger('estimated_minutes')->default(8);
            $table->string('resource_url', 255)->nullable();
            $table->json('tags')->nullable();
            $table->unsignedInteger('views_count')->default(0);
            $table->timestamp('published_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('education_materials');
        Schema::dropIfExists('education_enrollments');
        Schema::dropIfExists('education_events');
        Schema::dropIfExists('mentoring_requests');
        Schema::dropIfExists('experts');
    }
};
