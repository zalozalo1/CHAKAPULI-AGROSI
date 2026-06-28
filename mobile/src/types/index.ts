export type ThemeMode = "light" | "dark";

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceAlt: string;
  card: string;
  primary: string;
  primaryDark: string;
  primarySoft: string;
  onPrimary: string;
  text: string;
  textMuted: string;
  textFaint: string;
  border: string;
  inputBackground: string;
  danger: string;
  warning: string;
  success: string;
  tabBar: string;
  overlay: string;
  shadow: string;
}

export interface Theme {
  mode: ThemeMode;
  colors: ThemeColors;
}

export type Language = "en" | "ka";

export interface AccountSettings {
  pushNotifications: boolean;
  weatherAlerts: boolean;
  newsUpdates: boolean;
  themeMode: ThemeMode;
  language: Language;
}

export interface User {
  id: string;
  name: string;
  email: string;
  phone?: string;
  region?: string;
  avatar?: string;
  isGuest: boolean;
  bio?: string;
  experience?: string;
  currentLocation?: string;
  dateOfBirth?: string;
  settings?: AccountSettings;
}

export type ReactionType = "like" | "love" | "laugh" | "care" | "wow";
export type ReactionCounts = Partial<Record<ReactionType, number>>;

export interface Comment {
  id: string;
  author: string;
  text: string;
  parentId?: string;
  reactions?: ReactionCounts;
  myReaction?: ReactionType;
  replies?: Comment[];
  createdAt: number;
}

export interface Post {
  id: string;
  author: string;
  region?: string;
  emoji?: string;
  text: string;
  textKa?: string;
  image?: string;
  reactions: ReactionCounts;
  myReaction?: ReactionType;
  likes?: number;
  comments: Comment[];
  liked?: boolean;
  createdAt: number;
}

export type HarvestStatus = "planned" | "growing" | "harvested";

export interface Harvest {
  id: string;
  cropId: string;
  landId?: string;
  year: number;
  cropName: string;
  cropNameKa: string;
  emoji: string;
  color: string;
  area: string;
  unit: string;
  field?: string;
  plantedDate?: string;
  expectedHarvestDate?: string;
  expectedYield?: string;
  actualYield?: string;
  status: HarvestStatus;
  notes?: string;
  createdAt: number;
}

/**
 * A crop is one (plant + land) pair tracked across years. `records` holds every
 * yearly harvest (newest first); `current` points to this year's record if one
 * exists, the rest form the history.
 */
export interface Crop {
  cropId: string;
  landId?: string;
  field?: string;
  cropName: string;
  cropNameKa: string;
  emoji: string;
  color: string;
  currentYear: number;
  current?: Harvest;
  records: Harvest[];
}

export interface Land {
  id: string;
  name: string;
  regionId?: string;
  region?: string;
  cadastralCode?: string;
  source?: string;
  sourceId?: string;
  sourceUrl?: string;
  area?: string;
  notes?: string;
  x: number;
  y: number;
  longitude?: number;
  latitude?: number;
  boundary?: { longitude: number; latitude: number }[];
}

export interface Plant {
  id: string;
  name: string;
  nameKa: string;
  emoji: string;
  category: string;
  season: string;
  seasonKa: string;
  difficulty: "easy" | "medium" | "hard";
  water: string;
  sunlight: string;
  description: string;
  descriptionKa: string;
  tips: string[];
  tipsKa: string[];
  color: string;
}

export interface Region {
  id: string;
  name: string;
  nameKa: string;
  emoji: string;
  capital: string;
  climate: string;
  climateKa: string;
  specialty: string;
  specialtyKa: string;
  description: string;
  descriptionKa: string;
  crops: string[];
  cropsKa: string[];
  color: string;
}

export interface Tip {
  id: string;
  title: string;
  titleKa: string;
  category: string;
  emoji: string;
  summary: string;
  summaryKa: string;
  body: string;
  bodyKa: string;
  readMinutes: number;
}

export interface NewsItem {
  id: string;
  title: string;
  titleKa: string;
  source: string;
  date: string;
  tag: string;
  tagKa: string;
  emoji: string;
  summary: string;
  summaryKa: string;
  body: string;
  bodyKa: string;
  image: string;
  imageUrl?: string;
  url?: string;
}

export interface WeatherDay {
  day: string;
  dayKa: string;
  emoji: string;
  high: number;
  low: number;
}

export interface Weather {
  location: string;
  locationKa: string;
  temp: number;
  condition: string;
  conditionKa: string;
  emoji: string;
  humidity: number;
  wind: number;
  rainChance: number;
  advice: string;
  adviceKa: string;
  forecast: WeatherDay[];
}

export interface InterventionProtocol {
  prevention: string[];
  biological: string[];
  chemical: string[];
}

export interface DiagnosisCondition {
  condition_name: string;
  probability_match: number;
  description: string;
  intervention_protocol: InterventionProtocol;
}

export interface DiagnosisReport {
  plant_name?: string | null;
  overall_status: string;
  health_confidence: number;
  top_conditions: DiagnosisCondition[];
  non_plant_reason?: string | null;
}

export interface ProductCard {
  name: string;
  price_gel?: number | null;
  image_url?: string | null;
  url: string;
  summary?: string | null;
  usage_text?: string | null;
  category?: string | null;
  subcategory?: string | null;
  active_ingredient?: string | null;
  relevance?: number;
}

export interface AgentActivityStep {
  key: string;
  label: string;
  detail?: string;
  done?: boolean;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  time: string;
  image?: string; // user photo bubble
  report?: DiagnosisReport; // structured diagnosis card
  products?: ProductCard[]; // matched Agronom products
  activity?: AgentActivityStep[]; // visible while the assistant is gathering context/tools
  pending?: boolean; // assistant bubble still streaming
  error?: boolean; // render as an error state
}
