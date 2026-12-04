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
        Schema::create('crops', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->string('name');
            $table->string('scientific_name')->nullable();
            $table->string('crop_category', 50)->default('vegetable')->index();
            $table->text('description')->nullable();
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('crop_varieties', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('crop_id')->constrained('crops')->cascadeOnDelete();
            $table->string('variety_name');
            $table->json('characteristics')->nullable();
            $table->unsignedSmallInteger('growing_period_days')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index('crop_id');
        });

        Schema::create('crop_cycles', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('farm_id')->constrained('farms')->cascadeOnDelete();
            $table->foreignUlid('plot_id')->constrained('plots')->cascadeOnDelete();
            $table->foreignUlid('bed_id')->nullable()->constrained('beds')->nullOnDelete();
            $table->foreignUlid('crop_id')->constrained('crops')->restrictOnDelete();
            $table->foreignUlid('variety_id')->nullable()->constrained('crop_varieties')->nullOnDelete();
            $table->string('cycle_code', 50)->nullable();
            $table->date('planting_date');
            $table->date('expected_harvest_date')->nullable();
            $table->date('actual_harvest_date')->nullable();
            $table->unsignedInteger('initial_population')->nullable();
            $table->string('growth_stage', 40)->default('seedling')->index();
            $table->string('status', 30)->default('active')->index();
            $table->text('notes')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['farm_id', 'status']);
            $table->index(['plot_id', 'status']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('crop_cycles');
        Schema::dropIfExists('crop_varieties');
        Schema::dropIfExists('crops');
    }
};
