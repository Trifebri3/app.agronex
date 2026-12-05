<?php

namespace App\Services\Farm;

use App\Models\Farm;
use App\Models\FarmTransaction;
use App\Models\User;
use App\Services\IAM\AuditLogService;
use Illuminate\Http\Request;

class FarmFinanceService
{
    public const CATEGORY_LABELS = [
        'fertilizer' => 'Belanja Pupuk & Nutrisi',
        'labor' => 'Upah Buruh & Tenaga Kerja',
        'seed' => 'Bibit & Benih',
        'pesticide' => 'Pestisida & Hayati',
        'irrigation_energy' => 'Irigasi, Listrik & BBM',
        'equipment' => 'Sewa Alat & Olah Lahan',
        'packaging_transport' => 'Panen, Kemasan & Angkut',
        'harvest_sales' => 'Penjualan Hasil Panen',
        'other' => 'Biaya / Lainnya',
    ];

    public function __construct(public AuditLogService $auditLog) {}

    /**
     * @param  array<string, mixed>  $data
     */
    public function recordTransaction(Farm $farm, User $actor, array $data, Request $request): FarmTransaction
    {
        $quantity = isset($data['quantity']) && $data['quantity'] !== null ? (float) $data['quantity'] : null;
        $unitPrice = isset($data['unit_price']) && $data['unit_price'] !== null ? (float) $data['unit_price'] : null;
        $amount = isset($data['amount']) && $data['amount'] !== null
            ? (float) $data['amount']
            : (($quantity !== null && $unitPrice !== null) ? round($quantity * $unitPrice, 2) : 0.0);

        $transaction = $farm->transactions()->create([
            'plot_id' => $data['plot_id'] ?? null,
            'crop_cycle_id' => $data['crop_cycle_id'] ?? null,
            'created_by' => $actor->id,
            'transaction_type' => (string) $data['transaction_type'],
            'category' => (string) $data['category'],
            'title' => (string) $data['title'],
            'description' => $data['description'] ?? null,
            'transaction_date' => $data['transaction_date'],
            'quantity' => $quantity,
            'unit' => $data['unit'] ?? null,
            'unit_price' => $unitPrice,
            'amount' => $amount,
            'payment_method' => (string) ($data['payment_method'] ?? 'cash'),
            'vendor_or_worker' => $data['vendor_or_worker'] ?? null,
            'notes' => $data['notes'] ?? null,
        ]);

        $this->auditLog->record(
            action: 'farm.transaction_recorded',
            entityType: 'farm_transaction',
            entityId: $transaction->id,
            user: $actor,
            organizationId: $farm->organization_id,
            farmId: $farm->id,
            metadata: [
                'type' => $transaction->transaction_type,
                'category' => $transaction->category,
                'amount' => $transaction->amount,
                'plot_id' => $transaction->plot_id,
            ],
            request: $request,
        );

        return $transaction->load(['plot:id,name', 'cropCycle.crop:id,name', 'creator:id,name']);
    }

    public function deleteTransaction(FarmTransaction $transaction, User $actor, Request $request): void
    {
        $farm = $transaction->farm;
        $transaction->delete();

        $this->auditLog->record(
            action: 'farm.transaction_deleted',
            entityType: 'farm_transaction',
            entityId: $transaction->id,
            user: $actor,
            organizationId: $farm->organization_id,
            farmId: $farm->id,
            metadata: ['title' => $transaction->title, 'amount' => $transaction->amount],
            request: $request,
        );
    }

    /**
     * Build comprehensive financial & cost analytics for a farm.
     *
     * @return array<string, mixed>
     */
    public function buildAnalytics(Farm $farm, ?string $startDate = null, ?string $endDate = null, ?string $plotId = null): array
    {
        $query = $farm->transactions()->with(['plot:id,name,area,area_unit']);

        if ($startDate !== null && $startDate !== '') {
            $query->whereDate('transaction_date', '>=', $startDate);
        }

        if ($endDate !== null && $endDate !== '') {
            $query->whereDate('transaction_date', '<=', $endDate);
        }

        if ($plotId !== null && $plotId !== '') {
            $query->where('plot_id', $plotId);
        }

        $transactions = $query->orderByDesc('transaction_date')->get();

        $totalExpense = 0.0;
        $totalIncome = 0.0;
        $expenseByCategory = [];
        $plotBuckets = [];
        $monthBuckets = [];

        foreach ($farm->plots()->orderBy('name')->get() as $plot) {
            $plotAreaM2 = $this->convertToM2($plot->area, $plot->area_unit ?? 'm2');
            $plotBuckets[$plot->id] = [
                'plot_id' => $plot->id,
                'plot_name' => $plot->name,
                'area_m2' => $plotAreaM2,
                'expense' => 0.0,
                'income' => 0.0,
                'net' => 0.0,
                'transactions_count' => 0,
            ];
        }

        $generalBucket = [
            'plot_id' => null,
            'plot_name' => 'Umum / Seluruh Lahan',
            'area_m2' => null,
            'expense' => 0.0,
            'income' => 0.0,
            'net' => 0.0,
            'transactions_count' => 0,
        ];

        foreach ($transactions as $tx) {
            $amount = (float) $tx->amount;
            $monthKey = $tx->transaction_date->format('Y-m');

            if (! isset($monthBuckets[$monthKey])) {
                $monthBuckets[$monthKey] = [
                    'month' => $monthKey,
                    'expense' => 0.0,
                    'income' => 0.0,
                    'net' => 0.0,
                ];
            }

            if ($tx->transaction_type === 'income') {
                $totalIncome += $amount;
                $monthBuckets[$monthKey]['income'] += $amount;
            } else {
                $totalExpense += $amount;
                $monthBuckets[$monthKey]['expense'] += $amount;

                if (! isset($expenseByCategory[$tx->category])) {
                    $expenseByCategory[$tx->category] = [
                        'category' => $tx->category,
                        'label' => self::CATEGORY_LABELS[$tx->category] ?? $tx->category,
                        'total' => 0.0,
                        'count' => 0,
                        'share_percent' => 0.0,
                    ];
                }
                $expenseByCategory[$tx->category]['total'] += $amount;
                $expenseByCategory[$tx->category]['count']++;
            }

            $monthBuckets[$monthKey]['net'] = $monthBuckets[$monthKey]['income'] - $monthBuckets[$monthKey]['expense'];

            if ($tx->plot_id !== null && isset($plotBuckets[$tx->plot_id])) {
                if ($tx->transaction_type === 'income') {
                    $plotBuckets[$tx->plot_id]['income'] += $amount;
                } else {
                    $plotBuckets[$tx->plot_id]['expense'] += $amount;
                }
                $plotBuckets[$tx->plot_id]['net'] = $plotBuckets[$tx->plot_id]['income'] - $plotBuckets[$tx->plot_id]['expense'];
                $plotBuckets[$tx->plot_id]['transactions_count']++;
            } else {
                if ($tx->transaction_type === 'income') {
                    $generalBucket['income'] += $amount;
                } else {
                    $generalBucket['expense'] += $amount;
                }
                $generalBucket['net'] = $generalBucket['income'] - $generalBucket['expense'];
                $generalBucket['transactions_count']++;
            }
        }

        // Compute category percentage shares and sort descending
        $categoryBreakdown = array_values($expenseByCategory);
        foreach ($categoryBreakdown as &$item) {
            $item['total'] = round($item['total'], 2);
            $item['share_percent'] = $totalExpense > 0 ? round(($item['total'] / $totalExpense) * 100, 1) : 0.0;
        }
        unset($item);
        usort($categoryBreakdown, fn (array $a, array $b): int => $b['total'] <=> $a['total']);

        // Plot breakdown with cost per m2
        $byPlot = [];
        foreach ($plotBuckets as $bucket) {
            $bucket['expense'] = round($bucket['expense'], 2);
            $bucket['income'] = round($bucket['income'], 2);
            $bucket['net'] = round($bucket['net'], 2);
            $bucket['cost_per_m2'] = ($bucket['area_m2'] !== null && $bucket['area_m2'] > 0)
                ? round($bucket['expense'] / $bucket['area_m2'], 2)
                : null;
            $byPlot[] = $bucket;
        }
        if ($generalBucket['transactions_count'] > 0) {
            $generalBucket['expense'] = round($generalBucket['expense'], 2);
            $generalBucket['income'] = round($generalBucket['income'], 2);
            $generalBucket['net'] = round($generalBucket['net'], 2);
            $generalBucket['cost_per_m2'] = null;
            $byPlot[] = $generalBucket;
        }

        ksort($monthBuckets);
        $monthlyTrend = array_slice(array_values($monthBuckets), -6);

        $farmAreaM2 = $this->convertToM2($farm->area, $farm->area_unit ?? 'ha');
        $totalAreaHa = $farmAreaM2 !== null && $farmAreaM2 > 0 ? round($farmAreaM2 / 10000, 4) : null;
        $netProfit = round($totalIncome - $totalExpense, 2);
        $roiPercent = $totalExpense > 0 ? round(($netProfit / $totalExpense) * 100, 1) : null;
        $costPerHectare = ($totalAreaHa !== null && $totalAreaHa > 0) ? round($totalExpense / $totalAreaHa, 2) : null;

        // Analytical Insights in Bahasa Indonesia
        $insights = [];
        if ($categoryBreakdown !== []) {
            $top = $categoryBreakdown[0];
            $insights[] = "Pos biaya terbesar adalah {$top['label']} sebesar Rp ".number_format($top['total'], 0, ',', '.')." ({$top['share_percent']}% dari total pengeluaran).";
        }
        $fertilizerTotal = $expenseByCategory['fertilizer']['total'] ?? 0.0;
        $laborTotal = $expenseByCategory['labor']['total'] ?? 0.0;
        if ($fertilizerTotal > 0 && $laborTotal > 0) {
            $dominant = $laborTotal > $fertilizerTotal ? 'upah tenaga kerja/buruh' : 'belanja pupuk & nutrisi';
            $insights[] = 'Perbandingan biaya utama: Belanja Pupuk Rp '.number_format($fertilizerTotal, 0, ',', '.').' vs Upah Buruh Rp '.number_format($laborTotal, 0, ',', '.')." (didominasi {$dominant}).";
        }
        if ($costPerHectare !== null && $totalExpense > 0) {
            $insights[] = 'Estimasi beban biaya pengelolaan saat ini Rp '.number_format($costPerHectare, 0, ',', '.').' per hektare.';
        }
        if ($totalIncome > 0 && $totalExpense > 0) {
            $statusProfit = $netProfit >= 0 ? 'surplus (untung)' : 'defisit (rugi)';
            $insights[] = "Status arus kas lahan berada pada kondisi {$statusProfit} dengan ROI {$roiPercent}%.";
        }

        return [
            'summary' => [
                'total_expense' => round($totalExpense, 2),
                'total_income' => round($totalIncome, 2),
                'net_profit' => $netProfit,
                'roi_percent' => $roiPercent,
                'total_area_ha' => $totalAreaHa,
                'cost_per_hectare' => $costPerHectare,
                'transactions_count' => $transactions->count(),
            ],
            'by_category' => $categoryBreakdown,
            'by_plot' => $byPlot,
            'monthly_trend' => $monthlyTrend,
            'insights' => $insights,
        ];
    }

    protected function convertToM2(?float $area, string $unit): ?float
    {
        if ($area === null || $area <= 0) {
            return null;
        }

        return match ($unit) {
            'ha' => $area * 10000,
            'are' => $area * 100,
            default => $area,
        };
    }
}
