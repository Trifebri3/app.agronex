<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('notification_preferences', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('user_id')->unique()->constrained('users')->cascadeOnDelete();
            $table->boolean('email_enabled')->default(true);
            $table->boolean('whatsapp_enabled')->default(true);
            $table->string('whatsapp_number', 30)->nullable()->index();
            $table->boolean('daily_report_enabled')->default(true);
            $table->string('daily_report_time', 10)->default('07:00');
            $table->boolean('alert_sensor_enabled')->default(true);
            $table->boolean('alert_automation_enabled')->default(true);
            $table->boolean('alert_mentoring_enabled')->default(true);
            $table->boolean('whatsapp_chatbot_enabled')->default(true);
            $table->timestamp('last_daily_report_sent_at')->nullable();
            $table->timestamps();
        });

        Schema::create('notification_logs', function (Blueprint $table): void {
            $table->ulid('id')->primary();
            $table->foreignUlid('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignUlid('farm_id')->nullable()->constrained('farms')->nullOnDelete();
            $table->string('channel', 20)->index(); // email | whatsapp
            $table->string('event_type', 40)->index(); // daily_report, test, mentoring_scheduled, whatsapp_bot_reply
            $table->string('recipient', 160);
            $table->string('subject', 200)->nullable();
            $table->text('message');
            $table->string('status', 30)->index(); // sent | skipped_unconfigured | failed
            $table->json('provider_response')->nullable();
            $table->timestamp('sent_at')->nullable();
            $table->timestamps();

            $table->index(['user_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('notification_logs');
        Schema::dropIfExists('notification_preferences');
    }
};
