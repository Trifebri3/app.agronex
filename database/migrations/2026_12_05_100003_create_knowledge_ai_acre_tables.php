<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('knowledge_categories', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->string('name', 120);
            $table->string('slug', 120)->unique();
            $table->text('description')->nullable();
            $table->foreignUlid('parent_id')->nullable()->constrained('knowledge_categories')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('knowledge_documents', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('category_id')->nullable()->constrained('knowledge_categories')->nullOnDelete();
            $table->string('title', 200);
            $table->longText('content');
            $table->string('document_type', 50)->default('sop'); // sop | scientific_paper | regen_guideline | crop_guide | local_practice
            $table->string('knowledge_class', 50)->default('expert_validated_practice')->index();
            // scientific_evidence | local_experience | expert_validated_practice | institutional_guideline | historical_farm_data | ai_generated_hypothesis
            $table->string('source_name', 160)->nullable();
            $table->string('source_url')->nullable();
            $table->string('author', 140)->nullable();
            $table->string('location_relevance', 120)->nullable();
            $table->string('crop_relevance', 120)->nullable()->index();
            $table->string('growth_stage_relevance', 60)->nullable();
            $table->string('validation_status', 30)->default('pending')->index(); // pending | approved | rejected
            $table->foreignUlid('approved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('published_at')->nullable();
            $table->unsignedInteger('version')->default(1);
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('knowledge_chunks', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('document_id')->constrained('knowledge_documents')->cascadeOnDelete();
            $table->unsignedInteger('chunk_index');
            $table->text('content');
            $table->json('metadata')->nullable();
            $table->string('embedding_reference')->nullable();
            $table->timestamps();
        });

        Schema::create('local_knowledge_records', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->string('title', 200);
            $table->text('description');
            $table->text('farming_practice');
            $table->string('location', 140)->nullable();
            $table->foreignUlid('contributor_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignUlid('crop_id')->nullable()->constrained('crops')->nullOnDelete();
            $table->foreignUlid('evidence_media_id')->nullable()->constrained('media_files')->nullOnDelete();
            $table->string('validation_status', 30)->default('unverified')->index(); // unverified | community_reviewed | expert_validated
            $table->foreignUlid('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('ai_providers', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->string('provider_name', 80);
            $table->string('provider_code', 40)->unique(); // GEMINI | OPENAI | ANTHROPIC | CUSTOM
            $table->string('base_url')->nullable();
            $table->string('status', 30)->default('active');
            $table->timestamps();
        });

        Schema::create('ai_models', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('provider_id')->constrained('ai_providers')->cascadeOnDelete();
            $table->string('model_name', 120);
            $table->string('model_type', 40)->default('multimodal'); // text | multimodal | embedding
            $table->json('capabilities')->nullable();
            $table->string('status', 30)->default('active');
            $table->timestamps();
        });

        Schema::create('ai_conversations', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignUlid('farm_id')->nullable()->constrained('farms')->nullOnDelete();
            $table->foreignUlid('crop_cycle_id')->nullable()->constrained('crop_cycles')->nullOnDelete();
            $table->string('title', 200);
            $table->string('mode', 30)->default('precision'); // precision | regen | diagnosis
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('ai_messages', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('conversation_id')->constrained('ai_conversations')->cascadeOnDelete();
            $table->string('role', 20); // user | assistant | system
            $table->longText('content');
            $table->foreignUlid('model_id')->nullable()->constrained('ai_models')->nullOnDelete();
            $table->json('token_usage')->nullable();
            $table->json('metadata')->nullable();
            $table->timestamp('created_at')->useCurrent();
        });

        Schema::create('ai_runs', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('conversation_id')->nullable()->constrained('ai_conversations')->nullOnDelete();
            $table->foreignUlid('provider_id')->nullable()->constrained('ai_providers')->nullOnDelete();
            $table->foreignUlid('model_id')->nullable()->constrained('ai_models')->nullOnDelete();
            $table->foreignUlid('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('task_type', 50); // chat | image_diagnosis | acre_recommendation | embedding
            $table->json('input_reference')->nullable();
            $table->json('output_reference')->nullable();
            $table->string('status', 30)->default('completed'); // completed | failed | provider_unconfigured
            $table->unsignedInteger('latency_ms')->nullable();
            $table->text('error_message')->nullable();
            $table->timestamps();
        });

        Schema::create('recommendations', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('farm_id')->constrained('farms')->cascadeOnDelete();
            $table->foreignUlid('plot_id')->nullable()->constrained('plots')->nullOnDelete();
            $table->foreignUlid('crop_cycle_id')->nullable()->constrained('crop_cycles')->nullOnDelete();
            $table->foreignUlid('ai_run_id')->nullable()->constrained('ai_runs')->nullOnDelete();
            $table->foreignUlid('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('title', 200);
            $table->string('mode', 30)->default('precision'); // precision | regen
            $table->text('condition_summary');
            $table->json('analysis');
            $table->json('structured_output');
            $table->string('risk_level', 30)->default('moderate'); // low | moderate | high | critical
            $table->string('recommendation_type', 50)->default('general'); // irrigation | fertilization | pest_disease | regenerative | general
            $table->string('status', 30)->default('active')->index(); // active | implemented | dismissed | evaluated
            $table->string('confidence_level', 30)->default('medium'); // low | medium | high
            $table->boolean('human_validation_required')->default(false);
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('recommendation_actions', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('recommendation_id')->constrained('recommendations')->cascadeOnDelete();
            $table->string('action_name', 200);
            $table->text('description');
            $table->string('timing', 120)->nullable();
            $table->json('required_materials')->nullable();
            $table->decimal('quantity', 12, 3)->nullable();
            $table->string('unit', 40)->nullable();
            $table->json('safety_notes')->nullable();
            $table->timestamps();
        });

        Schema::create('recommendation_evidence', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('recommendation_id')->constrained('recommendations')->cascadeOnDelete();
            $table->foreignUlid('knowledge_document_id')->nullable()->constrained('knowledge_documents')->nullOnDelete();
            $table->json('sensor_measurement_reference')->nullable();
            $table->string('evidence_type', 50); // scientific_evidence | local_experience | sensor_telemetry | field_observation
            $table->text('excerpt')->nullable();
            $table->decimal('relevance_score', 5, 3)->nullable();
            $table->timestamps();
        });

        Schema::create('recommendation_feedback', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('recommendation_id')->constrained('recommendations')->cascadeOnDelete();
            $table->foreignUlid('user_id')->constrained('users')->cascadeOnDelete();
            $table->boolean('action_taken')->default(true);
            $table->date('implementation_date')->nullable();
            $table->string('result', 40)->default('positive'); // positive | neutral | negative | pending
            $table->text('farmer_feedback')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('recommendation_feedback');
        Schema::dropIfExists('recommendation_evidence');
        Schema::dropIfExists('recommendation_actions');
        Schema::dropIfExists('recommendations');
        Schema::dropIfExists('ai_runs');
        Schema::dropIfExists('ai_messages');
        Schema::dropIfExists('ai_conversations');
        Schema::dropIfExists('ai_models');
        Schema::dropIfExists('ai_providers');
        Schema::dropIfExists('local_knowledge_records');
        Schema::dropIfExists('knowledge_chunks');
        Schema::dropIfExists('knowledge_documents');
        Schema::dropIfExists('knowledge_categories');
    }
};
