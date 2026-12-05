<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('farms', function (Blueprint $table): void {
            $table->json('geometry')->nullable()->after('longitude');
        });

        Schema::create('farm_transactions', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('farm_id')->constrained('farms')->cascadeOnDelete();
            $table->foreignUlid('plot_id')->nullable()->constrained('plots')->nullOnDelete();
            $table->foreignUlid('crop_cycle_id')->nullable()->constrained('crop_cycles')->nullOnDelete();
            $table->foreignUlid('created_by')->constrained('users')->cascadeOnDelete();
            $table->string('transaction_type', 20)->index(); // expense | income
            $table->string('category', 40)->index(); // fertilizer, labor, seed, pesticide, irrigation_energy, equipment, packaging_transport, harvest_sales, other
            $table->string('title', 160);
            $table->text('description')->nullable();
            $table->date('transaction_date')->index();
            $table->decimal('quantity', 12, 2)->nullable();
            $table->string('unit', 30)->nullable();
            $table->decimal('unit_price', 14, 2)->nullable();
            $table->decimal('amount', 15, 2);
            $table->string('payment_method', 30)->default('cash');
            $table->string('vendor_or_worker', 140)->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['farm_id', 'transaction_date']);
            $table->index(['farm_id', 'transaction_type', 'category']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('farm_transactions');

        Schema::table('farms', function (Blueprint $table): void {
            $table->dropColumn('geometry');
        });
    }
};
