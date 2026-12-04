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
        Schema::create('farms', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('organization_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignUlid('owner_id')->constrained('users')->restrictOnDelete();
            $table->string('name');
            $table->string('location')->nullable();
            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();
            $table->decimal('area', 12, 2)->nullable();
            $table->string('area_unit', 16)->default('ha');
            $table->decimal('elevation', 8, 2)->nullable();
            $table->text('description')->nullable();
            $table->string('farming_mode', 30)->default('precision')->index();
            $table->string('timezone', 64)->default('Asia/Jakarta');
            $table->timestamps();
            $table->softDeletes();

            $table->index(['organization_id', 'owner_id']);
        });

        Schema::create('farm_members', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('farm_id')->constrained('farms')->cascadeOnDelete();
            $table->foreignUlid('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignUlid('role_id')->constrained('roles')->restrictOnDelete();
            $table->timestamp('joined_at')->useCurrent();
            $table->string('status', 30)->default('active')->index();
            $table->timestamps();

            $table->unique(['farm_id', 'user_id']);
        });

        Schema::create('plots', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('farm_id')->constrained('farms')->cascadeOnDelete();
            $table->string('name');
            $table->decimal('area', 12, 2)->nullable();
            $table->string('area_unit', 16)->default('m2');
            $table->string('soil_type', 80)->nullable();
            $table->text('soil_description')->nullable();
            $table->json('geometry')->nullable();
            $table->string('status', 30)->default('active')->index();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['farm_id', 'status']);
        });

        Schema::create('beds', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('plot_id')->constrained('plots')->cascadeOnDelete();
            $table->string('name');
            $table->decimal('area', 12, 2)->nullable();
            $table->text('description')->nullable();
            $table->timestamps();
            $table->softDeletes();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('beds');
        Schema::dropIfExists('plots');
        Schema::dropIfExists('farm_members');
        Schema::dropIfExists('farms');
    }
};
