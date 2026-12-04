import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Plus } from 'lucide-react';
import { apiRequest, ApiError } from '@/services/apiClient';
import { useAuth } from '@/app/AuthContext';
import { ORG_TYPE_LABELS } from '@/utils/labels';
import type { Organization, OrganizationType } from '@/types/api';

export function OrganizationsPage() {
  const { refreshMe } = useAuth();
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: '',
    organization_type: 'cooperative' as OrganizationType,
    address: '',
    description: '',
  });

  const { data: organizations = [], isLoading } = useQuery({
    queryKey: ['organizations'],
    queryFn: async () => (await apiRequest<{ data: Organization[] }>('/organizations')).data,
  });

  const createOrg = useMutation({
    mutationFn: () =>
      apiRequest('/organizations', {
        method: 'POST',
        body: form,
      }),
    onSuccess: () => {
      setFormError(null);
      setForm({ name: '', organization_type: 'cooperative', address: '', description: '' });
      void queryClient.invalidateQueries({ queryKey: ['organizations'] });
      void refreshMe();
    },
    onError: (err) => {
      setFormError(err instanceof ApiError ? err.message : 'Gagal membuat organisasi baru.');
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    createOrg.mutate();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Organisasi</h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Kelola organisasi pertanian, koperasi, kelompok tani, maupun unit agribisnis multi-tenant.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          {isLoading ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-sm text-slate-500">
              Memuat daftar organisasi...
            </div>
          ) : (
            organizations.map((org) => (
              <div key={org.id} className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col gap-2">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-semibold text-base text-slate-900 flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-emerald-600" />
                      {org.name}
                    </h3>
                    {org.address && <p className="text-xs text-slate-500 mt-0.5">{org.address}</p>}
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                    {ORG_TYPE_LABELS[org.organization_type]}
                  </span>
                </div>
                {org.description && <p className="text-xs text-slate-600">{org.description}</p>}
                <div className="pt-2 border-t border-slate-100 text-xs text-slate-500 flex gap-4">
                  <span><strong>{org.farms_count ?? 0}</strong> lahan</span>
                  <span><strong>{org.members_count ?? 0}</strong> anggota</span>
                  <span>Status: {org.status === 'active' ? 'Aktif' : org.status}</span>
                </div>
              </div>
            ))
          )}
        </div>

        <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 h-fit">
          <h2 className="font-semibold text-slate-900 flex items-center gap-2">
            <Plus className="w-4 h-4 text-emerald-600" /> Buat Organisasi Baru
          </h2>
          {formError && (
            <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">{formError}</div>
          )}
          <input
            type="text"
            required
            placeholder="Nama organisasi"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            value={form.organization_type}
            onChange={(e) => setForm({ ...form, organization_type: e.target.value as OrganizationType })}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            {(Object.keys(ORG_TYPE_LABELS) as OrganizationType[]).map((t) => (
              <option key={t} value={t}>{ORG_TYPE_LABELS[t]}</option>
            ))}
          </select>
          <input
            type="text"
            placeholder="Alamat / wilayah"
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <textarea
            rows={2}
            placeholder="Deskripsi singkat"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={createOrg.isPending}
            className="w-full rounded-xl bg-emerald-600 text-white py-2 text-sm font-semibold hover:bg-emerald-700 cursor-pointer"
          >
            Simpan Organisasi
          </button>
        </form>
      </div>
    </div>
  );
}
