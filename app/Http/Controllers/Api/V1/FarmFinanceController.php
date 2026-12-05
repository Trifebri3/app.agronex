<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Farm;
use App\Models\FarmTransaction;
use App\Services\Farm\FarmFinanceService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

class FarmFinanceController extends Controller
{
    public function __construct(public FarmFinanceService $financeService) {}

    public function index(Request $request, Farm $farm): JsonResponse
    {
        Gate::authorize('view', $farm);

        $query = $farm->transactions()
            ->with(['plot:id,name', 'cropCycle.crop:id,name', 'creator:id,name'])
            ->orderByDesc('transaction_date')
            ->orderByDesc('created_at');

        if ($request->filled('transaction_type')) {
            $query->where('transaction_type', (string) $request->string('transaction_type'));
        }

        if ($request->filled('category')) {
            $query->where('category', (string) $request->string('category'));
        }

        if ($request->filled('plot_id')) {
            $query->where('plot_id', (string) $request->string('plot_id'));
        }

        if ($request->filled('start_date')) {
            $query->whereDate('transaction_date', '>=', (string) $request->string('start_date'));
        }

        if ($request->filled('end_date')) {
            $query->whereDate('transaction_date', '<=', (string) $request->string('end_date'));
        }

        return response()->json([
            'data' => $query->limit(200)->get(),
        ]);
    }

    public function analytics(Request $request, Farm $farm): JsonResponse
    {
        Gate::authorize('view', $farm);

        $data = $this->financeService->buildAnalytics(
            farm: $farm,
            startDate: $request->filled('start_date') ? (string) $request->string('start_date') : null,
            endDate: $request->filled('end_date') ? (string) $request->string('end_date') : null,
            plotId: $request->filled('plot_id') ? (string) $request->string('plot_id') : null,
        );

        return response()->json(['data' => $data]);
    }

    public function store(Request $request, Farm $farm): JsonResponse
    {
        Gate::authorize('logActivity', $farm);

        $validated = $request->validate([
            'plot_id' => ['nullable', 'string', 'exists:plots,id'],
            'crop_cycle_id' => ['nullable', 'string', 'exists:crop_cycles,id'],
            'transaction_type' => ['required', 'string', Rule::in(['expense', 'income'])],
            'category' => ['required', 'string', Rule::in(array_keys(FarmFinanceService::CATEGORY_LABELS))],
            'title' => ['required', 'string', 'max:160'],
            'description' => ['nullable', 'string', 'max:2000'],
            'transaction_date' => ['required', 'date'],
            'quantity' => ['nullable', 'numeric', 'min:0'],
            'unit' => ['nullable', 'string', 'max:30'],
            'unit_price' => ['nullable', 'numeric', 'min:0'],
            'amount' => ['nullable', 'numeric', 'min:0'],
            'payment_method' => ['nullable', 'string', Rule::in(['cash', 'transfer', 'credit', 'other'])],
            'vendor_or_worker' => ['nullable', 'string', 'max:140'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        if (! empty($validated['plot_id'])) {
            $plotBelongsToFarm = $farm->plots()->where('id', $validated['plot_id'])->exists();
            if (! $plotBelongsToFarm) {
                return response()->json([
                    'message' => 'Plot yang dipilih tidak termasuk dalam lahan ini.',
                    'errors' => ['plot_id' => ['Plot yang dipilih tidak termasuk dalam lahan ini.']],
                ], 422);
            }
        }

        if (empty($validated['amount']) && (empty($validated['quantity']) || empty($validated['unit_price']))) {
            return response()->json([
                'message' => 'Isi Total Nominal (Rp) atau lengkapi Jumlah dan Harga Satuan.',
                'errors' => ['amount' => ['Isi Total Nominal (Rp) atau lengkapi Jumlah dan Harga Satuan.']],
            ], 422);
        }

        $transaction = $this->financeService->recordTransaction($farm, $request->user(), $validated, $request);

        return response()->json([
            'message' => $transaction->transaction_type === 'income'
                ? 'Pemasukan / hasil panen berhasil dicatat.'
                : 'Biaya pengelolaan lahan berhasil dicatat.',
            'data' => $transaction,
        ], 201);
    }

    public function destroy(Request $request, FarmTransaction $transaction): JsonResponse
    {
        Gate::authorize('update', $transaction->farm);

        $this->financeService->deleteTransaction($transaction, $request->user(), $request);

        return response()->json([
            'message' => 'Catatan transaksi keuangan berhasil dihapus.',
        ]);
    }
}
