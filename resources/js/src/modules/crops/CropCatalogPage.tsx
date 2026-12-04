import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Leaf, Plus } from 'lucide-react';
import { apiRequest, ApiError } from '@/services/apiClient';
import { CROP_CATEGORY_LABELS } from '@/utils/labels';
import type { Crop, CropCategory } from '@/types/api';

export function CropCatalogPage() {
  const queryClient = useQueryClient();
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
      setForm({ name: '', scientific_name: '', crop_category: 'vegetable', description: '' });
      void queryClient.invalidateQueries({ queryKey: ['crops'] });
    },
    onError: (err) => {
      setFormError(err instanceof ApiError ? err.message : 'Gagal menambahkan jenis tanaman.');
    },
  });

  const addVariety = useMutation({
    mutationFn: ({ cropId, variety_name, growing_period_days }: { cropId: string; variety_name: string; growing_period_days: number | null }) =>
      apiRequest(`/crops/${cropId}/varieties`, {
        method: 'POST',
        body: { variety_name, growing_period_days },
      }),
    onSuccess: (_data, vars) => {
      setVarietyInputs((prev) => ({ ...prev, [vars.cropId]: { name: '', days: '' } }));
      void queryClient.invalidateQueries({ queryKey: ['crops'] });
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    createCrop.mutate();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Katalog Tanaman & Varietas</h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Referensi jenis tanaman, varietas, dan estimasi masa tanam untuk perencanaan siklus budidaya.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          {isLoading ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-sm text-slate-500">
              Memuat katalog tanaman...
            </div>
          ) : (
            crops.map((crop) => {
              const vInput = varietyInputs[crop.id] ?? { name: '', days: '' };
              return (
                <div key={crop.id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-semibold text-slate-900 flex items-center gap-2">
                        <Leaf className="w-4 h-4 text-emerald-600" />
                        {crop.name}
                      </h3>
                      {crop.scientific_name && (
                        <p className="text-xs italic text-slate-500">{crop.scientific_name}</p>
                      )}
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200">
                      {CROP_CATEGORY_LABELS[crop.crop_category]}
                    </span>
                  </div>
                  {crop.description && <p className="text-xs text-slate-600">{crop.description}</p>}

                  <div className="pt-2 border-t border-slate-100 space-y-2">
                    <div className="flex flex-wrap gap-2">
                      {(crop.varieties ?? []).map((v) => (
                        <span key={v.id} className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-medium">
                          {v.variety_name}
                          {v.growing_period_days ? ` · ${v.growing_period_days} hari` : ''}
                        </span>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <input
                        type="text"
                        placeholder="Tambah nama varietas"
                        value={vInput.name}
                        onChange={(e) =>
                          setVarietyInputs({ ...varietyInputs, [crop.id]: { ...vInput, name: e.target.value } })
                        }
                        className="flex-1 min-w-[140px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                      />
                      <input
                        type="number"
                        placeholder="Hari"
                        value={vInput.days}
                        onChange={(e) =>
                          setVarietyInputs({ ...varietyInputs, [crop.id]: { ...vInput, days: e.target.value } })
                        }
                        className="w-20 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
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
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                      >
                        Tambah Varietas
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 h-fit">
          <h2 className="font-semibold text-slate-900 flex items-center gap-2">
            <Plus className="w-4 h-4 text-emerald-600" /> Tambah Jenis Tanaman
          </h2>
          {formError && (
            <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">{formError}</div>
          )}
          <input
            type="text"
            required
            placeholder="Nama tanaman (mis. Jahe Merah)"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="text"
            placeholder="Nama ilmiah (opsional)"
            value={form.scientific_name}
            onChange={(e) => setForm({ ...form, scientific_name: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            value={form.crop_category}
            onChange={(e) => setForm({ ...form, crop_category: e.target.value as CropCategory })}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            {(Object.keys(CROP_CATEGORY_LABELS) as CropCategory[]).map((cat) => (
              <option key={cat} value={cat}>{CROP_CATEGORY_LABELS[cat]}</option>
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
            className="w-full rounded-xl bg-emerald-600 text-white py-2 text-sm font-semibold hover:bg-emerald-700 cursor-pointer"
          >
            Simpan Tanaman
          </button>
        </form>
      </div>
    </div>
  );
}
