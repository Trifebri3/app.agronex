<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'user_id',
    'email_enabled',
    'whatsapp_enabled',
    'whatsapp_number',
    'daily_report_enabled',
    'daily_report_time',
    'alert_sensor_enabled',
    'alert_automation_enabled',
    'alert_mentoring_enabled',
    'whatsapp_chatbot_enabled',
    'last_daily_report_sent_at',
])]
class NotificationPreference extends Model
{
    use HasUlids;

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'email_enabled' => 'boolean',
            'whatsapp_enabled' => 'boolean',
            'daily_report_enabled' => 'boolean',
            'alert_sensor_enabled' => 'boolean',
            'alert_automation_enabled' => 'boolean',
            'alert_mentoring_enabled' => 'boolean',
            'whatsapp_chatbot_enabled' => 'boolean',
            'last_daily_report_sent_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
