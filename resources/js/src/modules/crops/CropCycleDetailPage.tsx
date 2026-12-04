import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Camera, CloudOff, ClipboardCheck, Sprout } from 'lucide-react';
import { apiRequest, ApiError } from '@/services/apiClient';
import { readOfflineCache, writeOfflineCache } from '@/offline/db';
import { useOfflineSync } from '@/offline/useOfflineSync';
import { useAuth } from '@/app/AuthContext';
import {
  CYCLE_STATUS_LABELS,
  GROWTH_STAGE_LABELS,
  IMAGE_TYPE_LABELS,
  PLANT_CONDITION_LABELS,
} from '@/utils/labels';
import type { CropCycle, GrowthStage, ImageType, PlantCondition } from '@/types/api';

export function CropCycleDetailPage() {
  const { cycleId = '' } = useParams();
  const { auth } = useAuth();
  const { isOnline, enqueue } = useOfflineSync();
  const queryClient = useQueryClient();

  const [obsNotice, setObsNotice] = useState<string | null>(null);
  const [obsError, setObsError] = useState<string | null>(null);
  const [obsForm, setObsForm] = useState({
    observation_date: new Date().toISOString().slice(0, 10),
    observed_stage: 'early_vegetative' as GrowthStage,
    plant_condition: 'healthy' as PlantCondition,
    symptoms_text: '',
    notes: '',
    sync_cycle_stage: true,
  });

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [imageType, setImageType] = useState<ImageType>('leaf');
  const [photoNotice, setPhotoNotice] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const { data: cycle, isLoading } = useQuery({
    queryKey: ['crop-cycle', cycleId],
    queryFn: async () => {
      const cacheKey = `crop_cycle_detail_${cycleId}`;
      try {
        const res = await apiRequest<{ data: CropCycle }>(`/crop-cycles/${cycleId}`);
        await writeOfflineCache(cacheKey, res.data);
        return res.data;
      } catch (err) {
        if (!navigator.onLine) {
          const cached = await readOfflineCache<CropCycle>(cacheKey);
          if (cached) {
            return cached;
          }
        }
        throw err;
      }
    },
    enabled: Boolean(cycleId),
  });

  const updateStage = useMutation({
    mutationFn: (growth_stage: GrowthStage) =>
      apiRequest(`/crop-cycles/${cycleId}`, {
        method: 'PUT',
        body: { growth_stage },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['crop-cycle', cycleId] });
      void queryClient.invalidateQueries({ queryKey: ['crop-cycles'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
  });

  const handleRecordObservation = async (e: FormEvent) => {
    e.preventDefault();
    if (!cycle) {
      return;
    }
    setObsNotice(null);
    setObsError(null);

    const symptoms = obsForm.symptoms_text
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const payload = {
      crop_cycle_id: cycle.id,
      observation_date: obsForm.observation_date,
      observed_stage: obsForm.observed_stage,
      plant_condition: obsForm.plant_condition,
      symptoms,
      notes: obsForm.notes || null,
      sync_cycle_stage: obsForm.sync_cycle_stage,
    };

    try {
      if (!isOnline && auth?.user.id) {
        await enqueue({
          user_id: auth.user.id,
          farm_id: cycle.farm_id,
          entity_type: 'crop_observation',
          payload,
        });
        setObsForm({ ...obsForm, symptoms_text: '', notes: '' });
        setObsNotice('Observasi disimpan ke Antrean Offline (perangkat). Akan disinkronkan otomatis saat online.');
        return;
      }

      await apiRequest(`/crop-cycles/${cycle.id}/observations`, {
        method: 'POST',
        body: payload,
      });
      setObsForm({ ...obsForm, symptoms_text: '', notes: '' });
      setObsNotice('Observasi berhasil dicatat beserta kalkulasi umur tanaman (HST).');
      void queryClient.invalidateQueries({ queryKey: ['crop-cycle', cycleId] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    } catch (err) {
      setObsError(err instanceof ApiError ? err.message : 'Gagal menyimpan observasi tanaman.');
    }
  };

  const handleUploadPhoto = async (e: FormEvent) => {
    e.preventDefault();
    if (!photoFile || !cycle) {
      return;
    }
    setPhotoNotice(null);
    setPhotoError(null);

    try {
      const formData = new FormData();
      formData.append('photo', photoFile);
      formData.append('image_type', imageType);

      await apiRequest(`/crop-cycles/${cycle.id}/photos`, {
        method: 'POST',
        formData,
      });
      setPhotoFile(null);
      setPhotoNotice('Foto tanaman berhasil diunggah.');
      void queryClient.invalidateQueries({ queryKey: ['crop-cycle', cycleId] });
    } catch (err) {
      setPhotoError(err instanceof ApiError ? err.message : 'Gagal mengunggah foto tanaman.');
    }
  };

  if (isLoading || !cycle) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-sm text-slate-500">
        Memuat detail siklus tanam...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <Link to="/crop-cycles" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-emerald-700">
          <ArrowLeft className="w-3.5 h-3.5" /> Kembali ke Daftar Siklus Tanam
        </Link>

        <div className="mt-2 bg-white rounded-2xl border border-slate-200 p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold text-slate-900">
                {cycle.crop?.name}
                {cycle.variety ? ` · ${cycle.variety.variety_name}` : ''}
              </h1>
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                {cycle.age_days} HST
              </span>
              <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-700">
                {CYCLE_STATUS_LABELS[cycle.status]}
              </span>
            </div>
            <p className="text-sm text-slate-600 mt-1">
              {cycle.farm?.name} · {cycle.plot?.name}
              {cycle.bed ? ` · ${cycle.bed.name}` : ''} · Tanam {cycle.planting_date}
              {cycle.expected_harvest_date ? ` · Perkiraan Panen ${cycle.expected_harvest_date}` : ''}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-slate-600">Fase Pertumbuhan:</label>
            <select
              value={cycle.growth_stage}
              disabled={!isOnline || updateStage.isPending}
              onChange={(e) => updateStage.mutate(e.target.value as GrowthStage)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-emerald-600 focus:outline-none"
            >
              {(Object.keys(GROWTH_STAGE_LABELS) as GrowthStage[]).map((stage) => (
                <option key={stage} value={stage}>{GROWTH_STAGE_LABELS[stage]}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Linimasa Observasi & Galeri Foto */}
        <div className="lg:col-span-2 space-y-6">
          <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-semibold text-slate-900 flex items-center gap-2">
                <ClipboardCheck className="w-4 h-4 text-emerald-600" />
                Catatan Observasi Lapangan ({cycle.observations?.length ?? 0})
              </h2>
            </div>

            {(cycle.observations ?? []).length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Belum ada catatan observasi. Catat pengamatan pertama Anda di formulir sebelah kanan.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {(cycle.observations ?? []).map((obs) => (
                  <div key={obs.id} className="p-5 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-emerald-50 text-emerald-800">
                          {obs.plant_age_days} HST
                        </span>
                        <span className="text-xs font-semibold text-slate-800">
                          {GROWTH_STAGE_LABELS[obs.observed_stage]}
                        </span>
                        <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                          {PLANT_CONDITION_LABELS[obs.plant_condition]}
                        </span>
                      </div>
                      <span className="text-xs text-slate-400">{obs.observation_date}</span>
                    </div>
                    {obs.symptoms.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {obs.symptoms.map((sym, idx) => (
                          <span key={idx} className="text-[11px] px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                            {sym}
                          </span>
                        ))}
                      </div>
                    )}
                    {obs.notes && <p className="text-sm text-slate-700">{obs.notes}</p>}
                    <p className="text-xs text-slate-400">
                      Dicatat oleh {obs.creator?.name ?? 'Anggota'}
                      {obs.recorded_offline ? ' · Tersinkron dari Offline' : ''}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Galeri Foto Tanaman */}
          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <h2 className="font-semibold text-slate-900 flex items-center gap-2">
              <Camera className="w-4 h-4 text-emerald-600" />
              Foto Tanaman ({cycle.photos?.length ?? 0})
            </h2>

            {(cycle.photos ?? []).length === 0 ? (
              <p className="text-sm text-slate-500">Belum ada foto tanaman diunggah.</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {(cycle.photos ?? []).map((photo) => (
                  <div key={photo.id} className="rounded-xl border border-slate-200 overflow-hidden bg-slate-50">
                    {photo.media?.url && (
                      <img
                        src={photo.media.url}
                        alt={IMAGE_TYPE_LABELS[photo.image_type]}
                        className="w-full h-36 object-cover"
                      />
                    )}
                    <div className="p-2 text-xs flex items-center justify-between">
                      <span className="font-semibold text-slate-700">{IMAGE_TYPE_LABELS[photo.image_type]}</span>
                      <span className="text-slate-400">{photo.captured_at.slice(0, 10)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Form Observasi + Unggah Foto */}
        <div className="space-y-6">
          <form onSubmit={handleRecordObservation} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-slate-900 flex items-center gap-2">
                <Sprout className="w-4 h-4 text-emerald-600" />
                Catat Observasi
              </h2>
              {!isOnline && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
                  <CloudOff className="w-3 h-3" /> Offline
                </span>
              )}
            </div>

            {obsError && (
              <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">{obsError}</div>
            )}
            {obsNotice && (
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                {obsNotice}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700">Tanggal Observasi</label>
              <input
                type="date"
                required
                value={obsForm.observation_date}
                onChange={(e) => setObsForm({ ...obsForm, observation_date: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Fase Teramati</label>
              <select
                value={obsForm.observed_stage}
                onChange={(e) => setObsForm({ ...obsForm, observed_stage: e.target.value as GrowthStage })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {(Object.keys(GROWTH_STAGE_LABELS) as GrowthStage[]).map((stage) => (
                  <option key={stage} value={stage}>{GROWTH_STAGE_LABELS[stage]}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Kondisi Tanaman</label>
              <select
                value={obsForm.plant_condition}
                onChange={(e) => setObsForm({ ...obsForm, plant_condition: e.target.value as PlantCondition })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {(Object.keys(PLANT_CONDITION_LABELS) as PlantCondition[]).map((c) => (
                  <option key={c} value={c}>{PLANT_CONDITION_LABELS[c]}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Gejala (pisahkan dengan koma)</label>
              <input
                type="text"
                value={obsForm.symptoms_text}
                onChange={(e) => setObsForm({ ...obsForm, symptoms_text: e.target.value })}
                placeholder="daun keriting, klorosis ringan"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Catatan Lapangan</label>
              <textarea
                rows={3}
                value={obsForm.notes}
                onChange={(e) => setObsForm({ ...obsForm, notes: e.target.value })}
                placeholder="Pertumbuhan tajuk merata setelah penyiraman pagi..."
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={obsForm.sync_cycle_stage}
                onChange={(e) => setObsForm({ ...obsForm, sync_cycle_stage: e.target.checked })}
                className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
              />
              Perbarui fase siklus tanam mengikuti fase teramati
            </label>

            <button
              type="submit"
              className="w-full rounded-xl bg-emerald-600 text-white py-2 text-sm font-semibold hover:bg-emerald-700 cursor-pointer"
            >
              {isOnline ? 'Simpan Observasi' : 'Simpan ke Antrean Offline'}
            </button>
          </form>

          {/* Unggah Foto */}
          <form onSubmit={handleUploadPhoto} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h2 className="font-semibold text-slate-900 flex items-center gap-2">
              <Camera className="w-4 h-4 text-emerald-600" />
              Unggah Foto Tanaman
            </h2>
            {photoError && (
              <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">{photoError}</div>
            )}
            {photoNotice && (
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                {photoNotice}
              </div>
            )}
            <select
              value={imageType}
              onChange={(e) => setImageType(e.target.value as ImageType)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {(Object.keys(IMAGE_TYPE_LABELS) as ImageType[]).map((t) => (
                <option key={t} value={t}>{IMAGE_TYPE_LABELS[t]}</option>
              ))}
            </select>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => setPhotoFile(e.target.files?.[0] ?? null)}
              className="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:text-emerald-700 file:font-semibold"
            />
            <button
              type="submit"
              disabled={!photoFile || !isOnline}
              className="w-full rounded-xl bg-slate-900 text-white py-2 text-sm font-semibold hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              {isOnline ? 'Unggah Foto' : 'Hubungkan Internet untuk Mengunggah'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
