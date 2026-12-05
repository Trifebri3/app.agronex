<?php

namespace App\Console\Commands;

use App\Models\NotificationPreference;
use App\Services\Notifications\DailyFarmReportService;
use Illuminate\Console\Command;

class SendDailyFarmReportsCommand extends Command
{
    protected $signature = 'agronex:send-daily-reports {--force : Kirim sekarang tanpa memeriksa jam terjadwal}';

    protected $description = 'Kirim Laporan Harian sederhana kebun ke Email & WhatsApp (Fonnte) seluruh pengguna aktif.';

    public function handle(DailyFarmReportService $reportService): int
    {
        $nowTime = now()->format('H:i');
        $force = (bool) $this->option('force');

        $prefs = NotificationPreference::query()
            ->where('daily_report_enabled', true)
            ->with('user')
            ->get();

        $sentCount = 0;

        foreach ($prefs as $pref) {
            if ($pref->user === null) {
                continue;
            }

            if (! $force) {
                $alreadySentToday = $pref->last_daily_report_sent_at !== null
                    && $pref->last_daily_report_sent_at->isToday();
                if ($alreadySentToday || $pref->daily_report_time !== $nowTime) {
                    continue;
                }
            }

            $reportText = $reportService->composeDailyReportText($pref->user);
            $subject = 'Laporan Harian Kebun APP AGRONEX — '.now()->format('d/m/Y');
            $reportService->sendToUser($pref->user, $subject, $reportText, 'daily_report');
            $sentCount++;
        }

        $this->info("Laporan harian diproses untuk {$sentCount} pengguna.");

        return self::SUCCESS;
    }
}
