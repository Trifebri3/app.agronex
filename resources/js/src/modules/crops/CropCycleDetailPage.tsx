import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Camera, CloudOff, ClipboardCheck, Plus, Sprout } from 'lucide-react';
import { apiRequest, ApiError } from '@/services/apiClient';
import { readOfflineCache, writeOfflineCache } from '@/offline/db';
import { useOfflineSync } from '@/offline/useOfflineSync';
import { useAuth } from '@/app/AuthContext';
import { BottomSheet } from '@/components/native/BottomSheet';
import { useToast } from '@/components/native/ToastProvider';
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
  const { showToast } = useToast();
  const { isOnline, enqueue } = useOfflineSync();
  const queryClient = useQueryClient();
  const [mobileSheet, setMobileSheet] = useState<'obs' | 'photo' | null>(null);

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
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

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
      showToast('Fase pertumbuhan diperbarui.');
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
        setMobileSheet(null);
        showToast('Observasi disimpan ke Antrean Offline.', 'info');
        return;
      }

      await apiRequest(`/crop-cycles/${cycle.id}/observations`, {
        method: 'POST',
        body: payload,
      });
      setObsForm({ ...obsForm, symptoms_text: '', notes: '' });
      setMobileSheet(null);
      showToast('Observasi lapangan berhasil dicatat.');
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
    setPhotoError(null);
    setUploadingPhoto(true);

    try {
      const formData = new FormData();
      formData.append('photo', photoFile);
      formData.append('image_type', imageType);

      await apiRequest(`/crop-cycles/${cycle.id}/photos`, {
        method: 'POST',
        formData,
      });
      setPhotoFile(null);
      setMobileSheet(null);
      showToast('Foto tanaman berhasil diunggah.');
      void queryClient.invalidateQueries({ queryKey: ['crop-cycle', cycleId] });
    } catch (err) {
      setPhotoError(err instanceof ApiError ? err.message : 'Gagal mengunggah foto tanaman.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  if (isLoading || !cycle) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-32 bg-white rounded-2xl border border-slate-200" />
        <div className="h-60 bg-white rounded-2xl border border-slate-200" />
      </div>
    );
  }

  const observationFormContent = (
    <form onSubmit={handleRecordObservation} className="space-y-3">
      {obsError && (
        <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">{obsError}</div>
      )}

      <div>
        <label className="block text-xs font-semibold text-slate-700">Tanggal Observasi</label>
        <input
          type="date"
          required
          value={obsForm.observation_date}
          onChange={(e) => setObsForm({ ...obsForm, observation_date: e.target.value })}
          className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
        />
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label className="block text-xs font-semibold text-slate-700">Fase Teramati</label>
          <select
            value={obsForm.observed_stage}
            onChange={(e) => setObsForm({ ...obsForm, observed_stage: e.target.value as GrowthStage })}
            className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2.5 text-sm bg-white"
          >
            {(Object.keys(GROWTH_STAGE_LABELS) as GrowthStage[]).map((stage) => (
              <option key={stage} value={stage}>
                {GROWTH_STAGE_LABELS[stage]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700">Kondisi</label>
          <select
            value={obsForm.plant_condition}
            onChange={(e) => setObsForm({ ...obsForm, plant_condition: e.target.value as PlantCondition })}
            className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2.5 text-sm bg-white"
          >
            {(Object.keys(PLANT_CONDITION_LABELS) as PlantCondition[]).map((c) => (
              <option key={c} value={c}>
                {PLANT_CONDITION_LABELS[c]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700">Gejala (pisahkan koma)</label>
        <input
          type="text"
          value={obsForm.symptoms_text}
          onChange={(e) => setObsForm({ ...obsForm, symptoms_text: e.target.value })}
          placeholder="daun keriting, klorosis ringan"
          className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
        />
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700">Catatan Lapangan</label>
        <textarea
          rows={3}
          value={obsForm.notes}
          onChange={(e) => setObsForm({ ...obsForm, notes: e.target.value })}
          placeholder="Pertumbuhan tajuk merata setelah penyiraman pagi..."
          className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
        />
      </div>

      <label className="flex items-center gap-2 text-xs text-slate-600 py-1">
        <input
          type="checkbox"
          checked={obsForm.sync_cycle_stage}
          onChange={(e) => setObsForm({ ...obsForm, sync_cycle_stage: e.target.checked })}
          className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600 w-4 h-4"
        />
        Perbarui fase siklus tanam mengikuti fase teramati
      </label>

      <button
        type="submit"
        className="tap-scale w-full rounded-xl bg-emerald-600 text-white py-3 sm:py-2.5 text-sm font-semibold hover:bg-emerald-700 cursor-pointer"
      >
        {isOnline ? 'Simpan Observasi' : 'Simpan ke Antrean Offline'}
      </button>
    </form>
  );

  const photoFormContent = (
    <form onSubmit={handleUploadPhoto} className="space-y-3">
      {photoError && (
        <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">{photoError}</div>
      )}
      <div>
        <label className="block text-xs font-semibold text-slate-700">Kategori Bagian Tanaman</label>
        <select
          value={imageType}
          onChange={(e) => setImageType(e.target.value as ImageType)}
          className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white"
        >
          {(Object.keys(IMAGE_TYPE_LABELS) as ImageType[]).map((t) => (
            <option key={t} value={t}>
              {IMAGE_TYPE_LABELS[t]}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1">Ambil Foto / Pilih Galeri (maks. 5 MB)</label>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          onChange={(e) => setPhotoFile(e.target.files?.[0] ?? null)}
          className="block w-full text-xs text-slate-600 file:mr-3 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:bg-emerald-50 file:text-emerald-700 file:font-semibold"
        />
      </div>
      <button
        type="submit"
        disabled={!photoFile || !isOnline || uploadingPhoto}
        className="tap-scale w-full rounded-xl bg-slate-900 text-white py-3 sm:py-2.5 text-sm font-semibold hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
      >
        {uploadingPhoto
          ? 'Mengunggah...'
          : isOnline
            ? 'Unggah Foto Tanaman'
            : 'Hubungkan Internet untuk Mengunggah'}
      </button>
    </form>
  );

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Header Card */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-6 shadow-2xs space-y-3">
        <Link
          to="/crop-cycles"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-emerald-700"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Kembali ke Siklus Tanam
        </Link>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
                {cycle.crop?.name}
                {cycle.variety ? ` · ${cycle.variety.variety_name}` : ''}
              </h1>
              <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                {cycle.age_days} HST
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700">
                {CYCLE_STATUS_LABELS[cycle.status]}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              {cycle.farm?.name} · {cycle.plot?.name}
              {cycle.bed ? ` · ${cycle.bed.name}` : ''} · Tanam {cycle.planting_date}
              {cycle.expected_harvest_date ? ` · Panen ${cycle.expected_harvest_date}` : ''}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-slate-600 shrink-0">Fase:</label>
            <select
              value={cycle.growth_stage}
              disabled={!isOnline || updateStage.isPending}
              onChange={(e) => updateStage.mutate(e.target.value as GrowthStage)}
              className="flex-1 md:flex-none rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 focus:border-emerald-600 focus:outline-none"
            >
              {(Object.keys(GROWTH_STAGE_LABELS) as GrowthStage[]).map((stage) => (
                <option key={stage} value={stage}>
                  {GROWTH_STAGE_LABELS[stage]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Mobile 1-Tap Field Action Bar */}
        <div className="grid grid-cols-2 gap-2.5 pt-1 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileSheet('obs')}
            className="tap-scale flex items-center justify-center gap-1.5 py-3 rounded-2xl bg-emerald-600 text-white text-xs font-bold shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Catat Observasi
          </button>
          <button
            type="button"
            onClick={() => setMobileSheet('photo')}
            className="tap-scale flex items-center justify-center gap-1.5 py-3 rounded-2xl bg-slate-900 text-white text-xs font-bold shadow-xs cursor-pointer"
          >
            <Camera className="w-4 h-4" />
            Ambil Foto
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 space-y-5">
          {/* Observasi Timeline */}
          <section className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-2xs">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h2 className="font-bold text-sm sm:text-base text-slate-900 flex items-center gap-2">
                <ClipboardCheck className="w-4 h-4 text-emerald-600" />
                Catatan Observasi ({cycle.observations?.length ?? 0})
              </h2>
            </div>

            {(cycle.observations ?? []).length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Belum ada catatan observasi. Ketuk <strong>Catat Observasi</strong> untuk mulai merekam pengamatan.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {(cycle.observations ?? []).map((obs) => (
                  <div key={obs.id} className="p-4 sm:p-5 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-emerald-50 text-emerald-800">
                          {obs.plant_age_days} HST
                        </span>
                        <span className="text-xs font-semibold text-slate-800">
                          {GROWTH_STAGE_LABELS[obs.observed_stage]}
                        </span>
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-medium">
                          {PLANT_CONDITION_LABELS[obs.plant_condition]}
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-400">{obs.observation_date}</span>
                    </div>
                    {obs.symptoms.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {obs.symptoms.map((sym, idx) => (
                          <span
                            key={idx}
                            className="text-[11px] px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200"
                          >
                            {sym}
                          </span>
                        ))}
                      </div>
                    )}
                    {obs.notes && <p className="text-sm text-slate-700">{obs.notes}</p>}
                    <p className="text-[11px] text-slate-400">
                      Oleh {obs.creator?.name ?? 'Anggota'}
                      {obs.recorded_offline ? ' · Tersinkron Offline' : ''}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Galeri Foto */}
          <section className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 space-y-3.5 shadow-2xs">
            <h2 className="font-bold text-sm sm:text-base text-slate-900 flex items-center gap-2">
              <Camera className="w-4 h-4 text-emerald-600" />
              Foto Tanaman ({cycle.photos?.length ?? 0})
            </h2>

            {(cycle.photos ?? []).length === 0 ? (
              <p className="text-sm text-slate-500">Belum ada foto tanaman diunggah.</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {(cycle.photos ?? []).map((photo) => (
                  <div key={photo.id} className="rounded-2xl border border-slate-200 overflow-hidden bg-slate-50">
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

        {/* Desktop Side Forms */}
        <div className="hidden lg:block space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-bold text-slate-900 flex items-center gap-2">
                <Sprout className="w-4 h-4 text-emerald-600" />
                Catat Observasi
              </h2>
              {!isOnline && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
                  <CloudOff className="w-3 h-3" /> Offline
                </span>
              )}
            </div>
            {observationFormContent}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <h2 className="font-bold text-slate-900 flex items-center gap-2 mb-3">
              <Camera className="w-4 h-4 text-emerald-600" />
              Unggah Foto Tanaman
            </h2>
            {photoFormContent}
          </div>
        </div>
      </div>

      {/* Mobile BottomSheets */}
      <BottomSheet
        open={mobileSheet === 'obs'}
        onClose={() => setMobileSheet(null)}
        title="Catat Observasi Lapangan"
        subtitle={isOnline ? `${cycle.crop?.name} · ${cycle.age_days} HST` : 'Mode Offline · Tersimpan di perangkat'}
      >
        {observationFormContent}
      </BottomSheet>

      <BottomSheet
        open={mobileSheet === 'photo'}
        onClose={() => setMobileSheet(null)}
        title="Ambil / Unggah Foto Tanaman"
        subtitle={`${cycle.crop?.name} · ${cycle.plot?.name}`}
      >
        {photoFormContent}
      </BottomSheet>
    </div>
  );
}
