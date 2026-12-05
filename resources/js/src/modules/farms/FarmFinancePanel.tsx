import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  BarChart3,
  Lightbulb,
  Plus,
  Trash2,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { apiRequest, ApiError } from '@/services/apiClient';
import { BottomSheet } from '@/components/native/BottomSheet';
import { useToast } from '@/components/native/ToastProvider';
import type {
  Farm,
  FarmFinanceAnalytics,
  FarmTransaction,
  TransactionCategory,
  TransactionType,
} from '@/types/api';

const CATEGORY_OPTIONS: Array<{ value: TransactionCategory; label: string; type: TransactionType | 'both'; color: string }> = [
  { value: 'fertilizer', label: 'Belanja Pupuk & Nutrisi', type: 'expense', color: 'bg-emerald-500' },
  { value: 'labor', label: 'Upah Buruh & Tenaga Kerja', type: 'expense', color: 'bg-amber-500' },
  { value: 'seed', label: 'Bibit & Benih', type: 'expense', color: 'bg-teal-500' },
  { value: 'pesticide', label: 'Pestisida & Hayati', type: 'expense', color: 'bg-rose-500' },
  { value: 'irrigation_energy', label: 'Irigasi, Listrik & BBM', type: 'expense', color: 'bg-sky-500' },
  { value: 'equipment', label: 'Sewa Alat & Olah Lahan', type: 'expense', color: 'bg-indigo-500' },
  { value: 'packaging_transport', label: 'Panen, Kemasan & Angkut', type: 'expense', color: 'bg-purple-500' },
  { value: 'harvest_sales', label: 'Penjualan Hasil Panen', type: 'income', color: 'bg-emerald-600' },
  { value: 'other', label: 'Biaya / Pemasukan Lainnya', type: 'both', color: 'bg-slate-500' },
];

const CATEGORY_LABEL_MAP: Record<string, string> = Object.fromEntries(
  CATEGORY_OPTIONS.map((c) => [c.value, c.label]),
);

const CATEGORY_COLOR_MAP: Record<string, string> = Object.fromEntries(
  CATEGORY_OPTIONS.map((c) => [c.value, c.color]),
);

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: 'Tunai',
  transfer: 'Transfer Bank',
  credit: 'Kasbon / Tempo',
  other: 'Lainnya',
};

function formatRp(value: number): string {
  const sign = value < 0 ? '-' : '';
  return `${sign}Rp ${Math.round(Math.abs(value)).toLocaleString('id-ID')}`;
}

interface FarmFinancePanelProps {
  farm: Farm;
  prefillPlotId?: string | null;
  onClearPrefillPlot?: () => void;
}

export function FarmFinancePanel({ farm, prefillPlotId, onClearPrefillPlot }: FarmFinancePanelProps) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [filterPlotId, setFilterPlotId] = useState('');
  const [filterType, setFilterType] = useState<'' | TransactionType>('');
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [form, setForm] = useState({
    transaction_type: 'expense' as TransactionType,
    category: 'fertilizer' as TransactionCategory,
    plot_id: '',
    title: '',
    transaction_date: new Date().toISOString().slice(0, 10),
    quantity: '',
    unit: '',
    unit_price: '',
    amount: '',
    payment_method: 'cash',
    vendor_or_worker: '',
    notes: '',
  });

  useEffect(() => {
    if (prefillPlotId) {
      setForm((prev) => ({ ...prev, plot_id: prefillPlotId }));
      setMobileSheetOpen(true);
      onClearPrefillPlot?.();
    }
  }, [prefillPlotId, onClearPrefillPlot]);

  const analyticsQuery = useQuery({
    queryKey: ['farm-finance-analytics', farm.id, filterPlotId],
    queryFn: () => {
      const qs = filterPlotId ? `?plot_id=${filterPlotId}` : '';
      return apiRequest<{ data: FarmFinanceAnalytics }>(`/farms/${farm.id}/finance/analytics${qs}`).then((r) => r.data);
    },
  });

  const transactionsQuery = useQuery({
    queryKey: ['farm-transactions', farm.id, filterPlotId, filterType],
    queryFn: () => {
      const params = new URLSearchParams();
      if (filterPlotId) {
        params.set('plot_id', filterPlotId);
      }
      if (filterType) {
        params.set('transaction_type', filterType);
      }
      const qs = params.toString() ? `?${params.toString()}` : '';
      return apiRequest<{ data: FarmTransaction[] }>(`/farms/${farm.id}/transactions${qs}`).then((r) => r.data);
    },
  });

  const createTx = useMutation({
    mutationFn: () => {
      const qty = form.quantity ? Number(form.quantity) : null;
      const unitPrice = form.unit_price ? Number(form.unit_price) : null;
      const computedAmount =
        form.amount !== ''
          ? Number(form.amount)
          : qty !== null && unitPrice !== null
            ? Math.round(qty * unitPrice)
            : null;

      return apiRequest<{ message: string; data: FarmTransaction }>(`/farms/${farm.id}/transactions`, {
        method: 'POST',
        body: {
          transaction_type: form.transaction_type,
          category: form.category,
          plot_id: form.plot_id || null,
          title: form.title,
          transaction_date: form.transaction_date,
          quantity: qty,
          unit: form.unit || null,
          unit_price: unitPrice,
          amount: computedAmount,
          payment_method: form.payment_method,
          vendor_or_worker: form.vendor_or_worker || null,
          notes: form.notes || null,
        },
      });
    },
    onSuccess: (res) => {
      setFormError(null);
      setMobileSheetOpen(false);
      setForm({
        transaction_type: 'expense',
        category: 'fertilizer',
        plot_id: '',
        title: '',
        transaction_date: new Date().toISOString().slice(0, 10),
        quantity: '',
        unit: '',
        unit_price: '',
        amount: '',
        payment_method: 'cash',
        vendor_or_worker: '',
        notes: '',
      });
      showToast(res.message, 'success');
      void queryClient.invalidateQueries({ queryKey: ['farm-finance-analytics', farm.id] });
      void queryClient.invalidateQueries({ queryKey: ['farm-transactions', farm.id] });
    },
    onError: (err) => {
      const msg = err instanceof ApiError ? err.message : 'Gagal mencatat transaksi keuangan.';
      setFormError(msg);
      showToast(msg, 'error');
    },
  });

  const deleteTx = useMutation({
    mutationFn: (id: string) => apiRequest<{ message: string }>(`/farm-transactions/${id}`, { method: 'DELETE' }),
    onSuccess: (res) => {
      showToast(res.message, 'info');
      void queryClient.invalidateQueries({ queryKey: ['farm-finance-analytics', farm.id] });
      void queryClient.invalidateQueries({ queryKey: ['farm-transactions', farm.id] });
    },
    onError: (err) => showToast(err instanceof ApiError ? err.message : 'Gagal menghapus catatan.', 'error'),
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    createTx.mutate();
  };

  const updateQtyOrPrice = (field: 'quantity' | 'unit_price', val: string) => {
    const next = { ...form, [field]: val };
    const q = Number(next.quantity);
    const p = Number(next.unit_price);
    if (next.quantity !== '' && next.unit_price !== '' && !Number.isNaN(q) && !Number.isNaN(p)) {
      next.amount = String(Math.round(q * p));
    }
    setForm(next);
  };

  const applyQuickPreset = (
    type: TransactionType,
    category: TransactionCategory,
    sampleTitle: string,
    unit: string,
  ) => {
    setForm((prev) => ({
      ...prev,
      transaction_type: type,
      category,
      title: sampleTitle,
      unit,
    }));
  };

  const analytics = analyticsQuery.data;
  const transactions = transactionsQuery.data ?? [];
  const summary = analytics?.summary;

  const formContent = (
    <form onSubmit={handleSubmit} className="space-y-3">
      {formError && (
        <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">{formError}</div>
      )}

      {/* Toggle Jenis Transaksi */}
      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100">
        <button
          type="button"
          onClick={() =>
            setForm((prev) => ({
              ...prev,
              transaction_type: 'expense',
              category: prev.category === 'harvest_sales' ? 'fertilizer' : prev.category,
            }))
          }
          className={`tap-scale py-2 rounded-lg text-xs font-bold cursor-pointer ${
            form.transaction_type === 'expense' ? 'bg-rose-600 text-white shadow-2xs' : 'text-slate-600'
          }`}
        >
          Pengeluaran / Biaya
        </button>
        <button
          type="button"
          onClick={() =>
            setForm((prev) => ({
              ...prev,
              transaction_type: 'income',
              category: 'harvest_sales',
            }))
          }
          className={`tap-scale py-2 rounded-lg text-xs font-bold cursor-pointer ${
            form.transaction_type === 'income' ? 'bg-emerald-600 text-white shadow-2xs' : 'text-slate-600'
          }`}
        >
          Pemasukan / Panen
        </button>
      </div>

      {/* Tombol Preset Cepat */}
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => applyQuickPreset('expense', 'fertilizer', 'Belanja Pupuk NPK / Organik', 'kg')}
          className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold cursor-pointer"
        >
          + Belanja Pupuk
        </button>
        <button
          type="button"
          onClick={() => applyQuickPreset('expense', 'labor', 'Upah Buruh Harian Lapangan', 'HOK')}
          className="px-2 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold cursor-pointer"
        >
          + Bayar Buruh
        </button>
        <button
          type="button"
          onClick={() => applyQuickPreset('expense', 'pesticide', 'Belanja Pestisida / Hayati', 'liter')}
          className="px-2 py-1 rounded-lg bg-rose-50 text-rose-800 border border-rose-200 text-[10px] font-bold cursor-pointer"
        >
          + Pestisida
        </button>
        <button
          type="button"
          onClick={() => applyQuickPreset('income', 'harvest_sales', 'Penjualan Hasil Panen', 'kg')}
          className="px-2 py-1 rounded-lg bg-teal-50 text-teal-800 border border-teal-200 text-[10px] font-bold cursor-pointer"
        >
          + Jual Panen
        </button>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1">Kategori</label>
        <select
          value={form.category}
          onChange={(e) => setForm({ ...form, category: e.target.value as TransactionCategory })}
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
        >
          {CATEGORY_OPTIONS.filter((c) => c.type === 'both' || c.type === form.transaction_type).map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1">Judul / Uraian Transaksi *</label>
        <input
          type="text"
          required
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
          placeholder="Mis. Beli NPK Mutiara 2 sak / Upah 3 buruh siangi gulma"
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Plot / Blok</label>
          <select
            value={form.plot_id}
            onChange={(e) => setForm({ ...form, plot_id: e.target.value })}
            className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
          >
            <option value="">Umum / Seluruh Lahan</option>
            {(farm.plots ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal *</label>
          <input
            type="date"
            required
            value={form.transaction_date}
            onChange={(e) => setForm({ ...form, transaction_date: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
          />
        </div>
      </div>

      {/* Qty x Harga Satuan -> Auto Total */}
      <div className="grid grid-cols-3 gap-2">
        <div>
          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Jumlah</label>
          <input
            type="number"
            step="0.01"
            min="0"
            value={form.quantity}
            onChange={(e) => updateQtyOrPrice('quantity', e.target.value)}
            placeholder="4"
            className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Satuan</label>
          <input
            type="text"
            value={form.unit}
            onChange={(e) => setForm({ ...form, unit: e.target.value })}
            placeholder="kg / HOK / sak"
            className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Harga Satuan</label>
          <input
            type="number"
            min="0"
            value={form.unit_price}
            onChange={(e) => updateQtyOrPrice('unit_price', e.target.value)}
            placeholder="85000"
            className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1">Total Nominal (Rp) *</label>
        <input
          type="number"
          min="0"
          required
          value={form.amount}
          onChange={(e) => setForm({ ...form, amount: e.target.value })}
          placeholder="340000"
          className="w-full rounded-xl border border-emerald-400 bg-emerald-50/30 px-3 py-2.5 text-sm font-bold text-slate-900"
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Toko / Nama Buruh / Pembeli</label>
          <input
            type="text"
            value={form.vendor_or_worker}
            onChange={(e) => setForm({ ...form, vendor_or_worker: e.target.value })}
            placeholder="Kios Tani / Pak Ujang"
            className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Metode Bayar</label>
          <select
            value={form.payment_method}
            onChange={(e) => setForm({ ...form, payment_method: e.target.value })}
            className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
          >
            <option value="cash">Tunai</option>
            <option value="transfer">Transfer Bank</option>
            <option value="credit">Kasbon / Tempo</option>
            <option value="other">Lainnya</option>
          </select>
        </div>
      </div>

      <button
        type="submit"
        disabled={createTx.isPending}
        className="tap-scale w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold disabled:opacity-50 cursor-pointer"
      >
        {createTx.isPending ? 'Menyimpan...' : 'Simpan Catatan Keuangan'}
      </button>
    </form>
  );

  const maxMonthlyVal = Math.max(
    1,
    ...(analytics?.monthly_trend ?? []).flatMap((m) => [m.expense, m.income]),
  );

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Mobile Primary Button */}
      <div className="lg:hidden">
        <button
          type="button"
          onClick={() => setMobileSheetOpen(true)}
          className="tap-scale w-full flex items-center justify-center gap-2 py-3 rounded-2xl bg-emerald-600 text-white text-sm font-bold shadow-xs cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Catat Biaya Pupuk / Upah Buruh / Panen
        </button>
      </div>

      {/* Kartu KPI Keuangan 4 Kolom */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase text-slate-500">Total Biaya</span>
            <ArrowDownCircle className="w-4 h-4 text-rose-500" />
          </div>
          <p className="mt-2 text-lg sm:text-xl font-extrabold text-rose-700">
            {formatRp(summary?.total_expense ?? 0)}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">{summary?.transactions_count ?? 0} total catatan</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase text-slate-500">Pemasukan Panen</span>
            <ArrowUpCircle className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-lg sm:text-xl font-extrabold text-emerald-700">
            {formatRp(summary?.total_income ?? 0)}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Penjualan &amp; hasil kebun</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase text-slate-500">Laba / Margin</span>
            <TrendingUp className="w-4 h-4 text-teal-600" />
          </div>
          <p
            className={`mt-2 text-lg sm:text-xl font-extrabold ${
              (summary?.net_profit ?? 0) >= 0 ? 'text-emerald-800' : 'text-rose-700'
            }`}
          >
            {formatRp(summary?.net_profit ?? 0)}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {summary?.roi_percent !== null && summary?.roi_percent !== undefined
              ? `ROI ${summary.roi_percent}%`
              : 'Belum ada rasio ROI'}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase text-slate-500">Biaya / Hektar</span>
            <Wallet className="w-4 h-4 text-slate-500" />
          </div>
          <p className="mt-2 text-lg sm:text-xl font-extrabold text-slate-900">
            {summary?.cost_per_hectare !== null && summary?.cost_per_hectare !== undefined
              ? formatRp(summary.cost_per_hectare)
              : '—'}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {summary?.total_area_ha ? `Luas acuan ${summary.total_area_ha} ha` : 'Isi luas lahan / polygon'}
          </p>
        </div>
      </div>

      {/* Analisa Cerdas Biaya */}
      {analytics && analytics.insights.length > 0 && (
        <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200 p-4 space-y-1.5">
          <p className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
            <Lightbulb className="w-4 h-4 text-emerald-700" />
            Analisa Pengelolaan Biaya Lahan
          </p>
          <ul className="text-xs text-emerald-950 space-y-1 list-disc pl-4">
            {analytics.insights.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Grid Utama: Analisa & Riwayat (Kiri) + Form Catat (Kanan Desktop) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 space-y-4">
          {/* Breakdown Kategori & Tren Bulanan */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Breakdown Pengeluaran per Kategori */}
            <section className="bg-white rounded-2xl border border-slate-200/90 p-4 space-y-3 shadow-2xs">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <BarChart3 className="w-4 h-4 text-emerald-600" />
                  Struktur Biaya per Kategori
                </h3>
              </div>

              {(analytics?.by_category ?? []).length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">
                  Belum ada data biaya tercatat untuk dianalisa.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {(analytics?.by_category ?? []).map((cat) => (
                    <div key={cat.category} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-700 truncate">{cat.label}</span>
                        <span className="font-bold text-slate-900 shrink-0">
                          {formatRp(cat.total)} ({cat.share_percent}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${CATEGORY_COLOR_MAP[cat.category] ?? 'bg-emerald-500'}`}
                          style={{ width: `${Math.max(4, cat.share_percent)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Tren Bulanan Biaya vs Pemasukan */}
            <section className="bg-white rounded-2xl border border-slate-200/90 p-4 space-y-3 shadow-2xs">
              <h3 className="text-sm font-bold text-slate-900">Tren Bulanan (Biaya vs Panen)</h3>
              {(analytics?.monthly_trend ?? []).length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">Belum ada histori bulanan.</p>
              ) : (
                <div className="space-y-2.5">
                  {(analytics?.monthly_trend ?? []).map((m) => (
                    <div key={m.month} className="space-y-1 text-[11px]">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-700">{m.month}</span>
                        <span className="text-slate-500">
                          Biaya <strong className="text-rose-700">{formatRp(m.expense)}</strong> · Panen{' '}
                          <strong className="text-emerald-700">{formatRp(m.income)}</strong>
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <div className="h-2 rounded-full bg-rose-50 overflow-hidden">
                          <div
                            className="h-full bg-rose-500 rounded-full"
                            style={{ width: `${Math.round((m.expense / maxMonthlyVal) * 100)}%` }}
                          />
                        </div>
                        <div className="h-2 rounded-full bg-emerald-50 overflow-hidden">
                          <div
                            className="h-full bg-emerald-500 rounded-full"
                            style={{ width: `${Math.round((m.income / maxMonthlyVal) * 100)}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Analisa Biaya per Plot / Blok */}
          {(analytics?.by_plot ?? []).length > 0 && (
            <section className="bg-white rounded-2xl border border-slate-200/90 p-4 space-y-2.5 shadow-2xs">
              <h3 className="text-sm font-bold text-slate-900">Analisa Biaya &amp; Hasil per Plot / Blok</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {(analytics?.by_plot ?? []).map((row) => (
                  <div
                    key={row.plot_id ?? 'general'}
                    className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-slate-900 truncate">{row.plot_name}</p>
                      {row.cost_per_m2 !== null && (
                        <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[10px] font-semibold text-slate-600">
                          {formatRp(row.cost_per_m2)}/m²
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-rose-700 font-semibold">Biaya: {formatRp(row.expense)}</span>
                      <span className="text-emerald-700 font-semibold">Panen: {formatRp(row.income)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Daftar Riwayat Transaksi */}
          <section className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-2xs">
            <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                Buku Kas Pengelolaan Lahan ({transactions.length})
              </h3>
              <div className="flex items-center gap-2">
                <select
                  value={filterPlotId}
                  onChange={(e) => setFilterPlotId(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700"
                >
                  <option value="">Semua Plot</option>
                  {(farm.plots ?? []).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <select
                  value={filterType}
                  onChange={(e) => setFilterType(e.target.value as '' | TransactionType)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700"
                >
                  <option value="">Semua Jenis</option>
                  <option value="expense">Pengeluaran</option>
                  <option value="income">Pemasukan</option>
                </select>
              </div>
            </div>

            {transactions.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Belum ada catatan biaya pupuk, upah buruh, atau pemasukan panen di lahan ini.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {transactions.map((tx) => {
                  const isIncome = tx.transaction_type === 'income';
                  return (
                    <div key={tx.id} className="px-4 py-3.5 flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              isIncome ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'
                            }`}
                          >
                            {CATEGORY_LABEL_MAP[tx.category] ?? tx.category}
                          </span>
                          {tx.plot && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-700">
                              {tx.plot.name}
                            </span>
                          )}
                          <span className="text-[11px] text-slate-400">{tx.transaction_date.slice(0, 10)}</span>
                        </div>
                        <p className="text-sm font-semibold text-slate-900">{tx.title}</p>
                        <p className="text-[11px] text-slate-500">
                          {tx.quantity !== null && tx.unit_price !== null
                            ? `${tx.quantity} ${tx.unit ?? ''} × ${formatRp(tx.unit_price)} · `
                            : ''}
                          {tx.vendor_or_worker ? `${tx.vendor_or_worker} · ` : ''}
                          {PAYMENT_METHOD_LABELS[tx.payment_method] ?? tx.payment_method}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`text-sm font-extrabold ${
                            isIncome ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {isIncome ? '+' : '-'}
                          {formatRp(tx.amount)}
                        </span>
                        <button
                          type="button"
                          title="Hapus catatan"
                          onClick={() => deleteTx.mutate(tx.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Desktop Sidebar Form */}
        <aside className="hidden lg:block bg-white rounded-2xl border border-slate-200 p-5 h-fit sticky top-20">
          <h3 className="font-bold text-slate-900 flex items-center gap-2 mb-3">
            <Wallet className="w-4 h-4 text-emerald-600" />
            Catat Pembiayaan / Panen
          </h3>
          {formContent}
        </aside>
      </div>

      {/* Mobile BottomSheet Form */}
      <BottomSheet
        open={mobileSheetOpen}
        onClose={() => setMobileSheetOpen(false)}
        title="Catat Pembiayaan / Hasil Panen"
        subtitle={farm.name}
      >
        {formContent}
      </BottomSheet>
    </div>
  );
}

