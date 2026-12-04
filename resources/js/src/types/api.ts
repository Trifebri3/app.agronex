export type OrganizationType = 'individual' | 'cooperative' | 'agribusiness' | 'research' | 'ngo';
export type FarmingMode = 'precision' | 'regen' | 'hybrid';
export type PlotStatus = 'active' | 'fallow' | 'preparing' | 'archived';
export type CropCategory = 'vegetable' | 'fruit' | 'grain' | 'herb' | 'legume' | 'tuber' | 'spice' | 'other';
export type GrowthStage =
  | 'seedling'
  | 'early_vegetative'
  | 'late_vegetative'
  | 'flowering'
  | 'fruiting'
  | 'ripening'
  | 'harvesting'
  | 'completed'
  | 'failed';
export type CropCycleStatus = 'planned' | 'active' | 'harvested' | 'terminated';
export type PlantCondition = 'excellent' | 'healthy' | 'mild_stress' | 'moderate_stress' | 'critical';
export type ActivityType =
  | 'land_prep'
  | 'planting'
  | 'irrigation'
  | 'fertilization'
  | 'composting'
  | 'mulching'
  | 'pruning'
  | 'pest_control'
  | 'harvest'
  | 'maintenance'
  | 'other';
export type ImageType = 'canopy' | 'leaf' | 'stem' | 'fruit' | 'root' | 'soil' | 'pest' | 'general';

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  avatar: string | null;
  preferred_language: string;
  email_verified_at: string | null;
  created_at: string | null;
}

export interface RoleSummary {
  id?: string;
  name: string;
  slug: string;
  scope?: string;
  description?: string | null;
  permissions?: string[];
}

export interface Organization {
  id: string;
  name: string;
  organization_type: OrganizationType;
  description: string | null;
  address: string | null;
  status: string;
  farms_count?: number;
  members_count?: number;
  members?: Array<{
    id: string;
    status: string;
    user: User | null;
    role: RoleSummary | null;
  }>;
  created_at?: string | null;
}

export interface AuthMePayload {
  user: User;
  organizations: Array<{
    id: string;
    name: string;
    organization_type: OrganizationType;
    role: RoleSummary;
  }>;
  farm_memberships: Array<{
    farm_id: string;
    farm_name: string;
    role: RoleSummary;
  }>;
}

export interface Bed {
  id: string;
  plot_id: string;
  name: string;
  area: number | null;
  description: string | null;
}

export interface Plot {
  id: string;
  farm_id: string;
  name: string;
  area: number | null;
  area_unit: string;
  soil_type: string | null;
  soil_description: string | null;
  status: PlotStatus;
  beds_count?: number;
  crop_cycles_count?: number;
  beds?: Bed[];
}

export interface Farm {
  id: string;
  organization_id: string;
  owner_id: string;
  name: string;
  location: string | null;
  latitude: number | null;
  longitude: number | null;
  area: number | null;
  area_unit: string;
  elevation: number | null;
  description: string | null;
  farming_mode: FarmingMode;
  timezone: string;
  plots_count?: number;
  crop_cycles_count?: number;
  active_crop_cycles_count?: number;
  organization?: Organization;
  owner?: User;
  plots?: Plot[];
}

export interface CropVariety {
  id: string;
  crop_id: string;
  variety_name: string;
  growing_period_days: number | null;
  characteristics: Record<string, unknown> | null;
}

export interface Crop {
  id: string;
  name: string;
  scientific_name: string | null;
  crop_category: CropCategory;
  description: string | null;
  varieties?: CropVariety[];
}

export interface CropObservation {
  id: string;
  client_uuid: string | null;
  crop_cycle_id: string;
  observation_date: string;
  plant_age_days: number;
  observed_stage: GrowthStage;
  plant_condition: PlantCondition;
  symptoms: string[];
  notes: string | null;
  recorded_offline: boolean;
  synced_at: string | null;
  creator?: User;
  created_at?: string | null;
}

export interface CropPhoto {
  id: string;
  crop_cycle_id: string;
  observation_id: string | null;
  image_type: ImageType;
  captured_at: string;
  media?: {
    id: string;
    file_name: string;
    mime_type: string;
    file_size: number;
    url: string;
  };
}

export interface CropCycle {
  id: string;
  farm_id: string;
  plot_id: string;
  bed_id: string | null;
  crop_id: string;
  variety_id: string | null;
  cycle_code: string | null;
  planting_date: string;
  expected_harvest_date: string | null;
  actual_harvest_date: string | null;
  age_days: number;
  initial_population: number | null;
  growth_stage: GrowthStage;
  status: CropCycleStatus;
  notes: string | null;
  farm?: Farm;
  plot?: Plot;
  bed?: Bed;
  crop?: Crop;
  variety?: CropVariety;
  observations_count?: number;
  photos_count?: number;
  observations?: CropObservation[];
  photos?: CropPhoto[];
}

export interface FarmActivity {
  id: string;
  client_uuid: string | null;
  farm_id: string;
  plot_id: string | null;
  bed_id: string | null;
  crop_cycle_id: string | null;
  activity_type: ActivityType;
  activity_date: string;
  description: string;
  quantity: number | null;
  unit: string | null;
  recorded_offline: boolean;
  synced_at: string | null;
  user?: User;
  plot?: Plot;
}

export interface AuditLogItem {
  id: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  ip_address: string | null;
  metadata: Record<string, unknown> | null;
  user?: User;
  created_at: string;
}

export interface DashboardSummary {
  metrics: {
    organizations_count: number;
    farms_count: number;
    plots_count: number;
    active_crop_cycles_count: number;
    observations_last_7_days: number;
    farms_by_mode: Record<string, number>;
  };
  active_crop_cycles: CropCycle[];
  recent_activities: FarmActivity[];
}

