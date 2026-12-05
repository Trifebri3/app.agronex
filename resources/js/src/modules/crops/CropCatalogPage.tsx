import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Leaf, Plus, Search } from 'lucide-react';
import { apiRequest, ApiError } from '@/services/apiClient';
import { BottomSheet } from '@/components/native/BottomSheet';
import { useToast } from '@/components/native/ToastProvider';
import { CROP_CATEGORY_LABELS } from '@/utils/labels';
import type { Crop, CropCategory } from '@/types/api';

export function CropCatalogPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [showSheet, setShowSheet] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: '',
    scientific_name: '',
    crop_category: 'vegetable' as CropCategory,
    description: '',
  });
  const [varietyInputs, setVarietyInputs] = useState<Record<string, { name: string; days: string }>>({});

  const { data: crops = [], isLoading } = useQuery({
    queryKey: ['crops'],
    queryFn: async () => (await apiRequest<{ data: Crop[] }>('/crops')).data,
  });

  const filteredCrops = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (q === '') {
      return crops;
    }
    return crops.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.scientific_name ?? '').toLowerCase().includes(q)
    );
  }, [crops, search]);

  const createCrop = useMutation({
    mutationFn: () =>
      apiRequest('/crops', {
        method: 'POST',
        body: {
          name: form.name,
          scientific_name: form.scientific_name || null,
          crop_category: form.crop_category,
          description: form.description || null,
        },
      }),
    onSuccess: () => {
      setFormError(null);
      setShowSheet(false);
      setForm({ name: '', scientific_name: '', crop_category: 'vegetable', description: '' });
      showToast('Jenis tanaman berhasil ditambahkan.');
      void queryClient.invalidateQueries({ queryKey: ['crops'] });
    },
    onError: (err) => {
      setFormError(err instanceof ApiError ? err.message : 'Gagal menambahkan jenis tanaman.');
    },
  });

  const addVariety = useMutation({
    mutationFn: ({
      cropId,
      variety_name,
      growing_period_days,
    }: {
      cropId: string;
      variety_name: string;
      growing_period_days: number | null;
    }) =>
      apiRequest(`/crops/${cropId}/varieties`, {
        method: 'POST',
        body: { variety_name, growing_period_days },
      }),
    onSuccess: (_data, vars) => {
      setVarietyInputs((prev) => ({ ...prev, [vars.cropId]: { name: '', days: '' } }));
      showToast('Varietas baru berhasil ditambahkan.');
      void queryClient.invalidateQueries({ queryKey: ['crops'] });
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    createCrop.mutate();
  };

  const createFormContent = (
    <form onSubmit={handleSubmit} className="space-y-3">
      {formError && (
        <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">{formError}</div>
      )}
      <input
        type="text"
        required
        placeholder="Nama tanaman (mis. Jahe Merah)"
        value={form.name}
        onChange={(e) => setForm({ ...form, name: e.target.value })}
        className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
      />
      <input
        type="text"
        placeholder="Nama ilmiah (opsional)"
        value={form.scientific_name}
        onChange={(e) => setForm({ ...form, scientific_name: e.target.value })}
        className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
      />
      <select
        value={form.crop_category}
        onChange={(e) => setForm({ ...form, crop_category: e.target.value as CropCategory })}
        className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white"
      >
        {(Object.keys(CROP_CATEGORY_LABELS) as CropCategory[]).map((cat) => (
          <option key={cat} value={cat}>
            {CROP_CATEGORY_LABELS[cat]}
          </option>
        ))}
      </select>
      <textarea
        rows={2}
        placeholder="Catatan agronomi / karakteristik utama"
        value={form.description}
        onChange={(e) => setForm({ ...form, description: e.target.value })}
        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
      />
      <button
        type="submit"
        disabled={createCrop.isPending}
        className="tap-scale w-full rounded-xl bg-emerald-600 text-white py-2.5 text-sm font-semibold hover:bg-emerald-700 cursor-pointer"
      >
        Simpan Tanaman
      </button>
    </form>
  );

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">Katalog Tanaman</h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Referensi komoditas, varietas, dan estimasi lama panen.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowSheet(true)}
          className="tap-scale lg:hidden inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Tanaman
        </button>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari nama tanaman atau nama ilmiah..."
          className="w-full rounded-2xl border border-slate-200 bg-white pl-10 pr-4 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 space-y-3.5">
          {isLoading ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-sm text-slate-500">
              Memuat katalog tanaman...
            </div>
          ) : (
            filteredCrops.map((crop) => {
              const vInput = varietyInputs[crop.id] ?? { name: '', days: '' };
              return (
                <div key={crop.id} className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 space-y-3 shadow-2xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-slate-900 flex items-center gap-2">
                        <Leaf className="w-4 h-4 text-emerald-600 shrink-0" />
                        {crop.name}
                      </h3>
                      {crop.scientific_name && (
                        <p className="text-xs italic text-slate-500">{crop.scientific_name}</p>
                      )}
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 shrink-0">
                      {CROP_CATEGORY_LABELS[crop.crop_category]}
                    </span>
                  </div>
                  {crop.description && <p className="text-xs text-slate-600">{crop.description}</p>}

                  <div className="pt-2 border-t border-slate-100 space-y-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      {(crop.varieties ?? []).map((v) => (
                        <span key={v.id} className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-medium">
                          {v.variety_name}
                          {v.growing_period_days ? ` · ${v.growing_period_days} hr` : ''}
                        </span>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <input
                        type="text"
                        placeholder="Tambah nama varietas"
                        value={vInput.name}
                        onChange={(e) =>
                          setVarietyInputs({ ...varietyInputs, [crop.id]: { ...vInput, name: e.target.value } })
                        }
                        className="flex-1 min-w-[130px] rounded-xl border border-slate-300 px-3 py-2 text-xs"
                      />
                      <input
                        type="number"
                        placeholder="Hari"
                        value={vInput.days}
                        onChange={(e) =>
                          setVarietyInputs({ ...varietyInputs, [crop.id]: { ...vInput, days: e.target.value } })
                        }
                        className="w-20 rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
                      />
                      <button
                        type="button"
                        disabled={!vInput.name.trim() || addVariety.isPending}
                        onClick={() =>
                          addVariety.mutate({
                            cropId: crop.id,
                            variety_name: vInput.name.trim(),
                            growing_period_days: vInput.days ? Number(vInput.days) : null,
                          })
                        }
                        className="tap-scale px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                      >
                        Tambah
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="hidden lg:block bg-white rounded-2xl border border-slate-200 p-5 h-fit">
          <h2 className="font-bold text-slate-900 flex items-center gap-2 mb-3">
            <Plus className="w-4 h-4 text-emerald-600" /> Tambah Jenis Tanaman
          </h2>
          {createFormContent}
        </div>
      </div>

      <BottomSheet
        open={showSheet}
        onClose={() => setShowSheet(false)}
        title="Tambah Jenis Tanaman"
        subtitle="Tambahkan komoditas baru ke katalog TERRA"
      >
        {createFormContent}
      </BottomSheet>
    </div>
  );
}
