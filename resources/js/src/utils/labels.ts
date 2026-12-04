import type {
  ActivityType,
  CropCategory,
  CropCycleStatus,
  FarmingMode,
  GrowthStage,
  ImageType,
  OrganizationType,
  PlantCondition,
  PlotStatus,
} from '@/types/api';

export const FARMING_MODE_LABELS: Record<FarmingMode, string> = {
  precision: 'Mode Presisi',
  regen: 'Mode Regeneratif',
  hybrid: 'Mode Hibrida',
};

export const GROWTH_STAGE_LABELS: Record<GrowthStage, string> = {
  seedling: 'Persemaian / Bibit',
  early_vegetative: 'Vegetatif Awal',
  late_vegetative: 'Vegetatif Lanjut',
  flowering: 'Pembungaan',
  fruiting: 'Pembuahan',
  ripening: 'Pematangan',
  harvesting: 'Masa Panen',
  completed: 'Selesai',
  failed: 'Gagal Tanam',
};

export const CYCLE_STATUS_LABELS: Record<CropCycleStatus, string> = {
  planned: 'Direncanakan',
  active: 'Aktif',
  harvested: 'Sudah Panen',
  terminated: 'Dihentikan',
};

export const PLANT_CONDITION_LABELS: Record<PlantCondition, string> = {
  excellent: 'Sangat Baik',
  healthy: 'Sehat',
  mild_stress: 'Stres Ringan',
  moderate_stress: 'Stres Sedang',
  critical: 'Kritis',
};

export const ACTIVITY_TYPE_LABELS: Record<ActivityType, string> = {
  land_prep: 'Olah Lahan',
  planting: 'Penanaman',
  irrigation: 'Penyiraman / Irigasi',
  fertilization: 'Pemupukan',
  composting: 'Pengomposan',
  mulching: 'Pemasangan Mulsa',
  pruning: 'Pemangkasan',
  pest_control: 'Pengendalian Hama/Penyakit',
  harvest: 'Panen',
  maintenance: 'Perawatan Rutin',
  other: 'Lainnya',
};

export const CROP_CATEGORY_LABELS: Record<CropCategory, string> = {
  vegetable: 'Sayuran',
  fruit: 'Buah-buahan',
  grain: 'Pangan / Biji-bijian',
  herb: 'Herbal / Biofarmaka',
  legume: 'Kacang-kacangan',
  tuber: 'Umbi-umbian',
  spice: 'Rempah / Bumbu',
  other: 'Lainnya',
};

export const PLOT_STATUS_LABELS: Record<PlotStatus, string> = {
  active: 'Aktif',
  fallow: 'Bera / Istirahat',
  preparing: 'Persiapan Lahan',
  archived: 'Diarsipkan',
};

export const ORG_TYPE_LABELS: Record<OrganizationType, string> = {
  individual: 'Petani Mandiri',
  cooperative: 'Koperasi / Kelompok Tani',
  agribusiness: 'Agribisnis / Perusahaan',
  research: 'Lembaga Riset',
  ngo: 'LSM / Komunitas',
};

export const IMAGE_TYPE_LABELS: Record<ImageType, string> = {
  canopy: 'Tajuk / Kanopi',
  leaf: 'Daun',
  stem: 'Batang',
  fruit: 'Buah',
  root: 'Akar',
  soil: 'Tanah',
  pest: 'Hama / Gejala Penyakit',
  general: 'Umum',
};

export const ROLE_LABELS: Record<string, string> = {
  org_owner: 'Pemilik Organisasi',
  org_admin: 'Admin Organisasi',
  farm_manager: 'Manajer Lahan',
  agronomist: 'Agronomis',
  field_operator: 'Operator Lapangan',
  viewer: 'Pemantau (Baca Saja)',
};

export const OFFLINE_ENTITY_LABELS: Record<string, string> = {
  farm_activity: 'Aktivitas Lahan',
  crop_observation: 'Observasi Tanaman',
};

export const SYNC_STATUS_LABELS: Record<string, string> = {
  pending: 'Menunggu Sinkron',
  syncing: 'Sedang Menyinkronkan',
  synced: 'Tersinkronisasi',
  rejected: 'Ditolak',
};
