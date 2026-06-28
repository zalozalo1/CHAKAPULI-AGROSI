import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  Comment,
  Crop,
  Harvest,
  HarvestStatus,
  Land,
  Plant,
  Post,
  ReactionType,
} from "@/types";
import { apiRequest } from "@/config/api";
import { feedSeed } from "@/data/feed";
import { plants as plantSeed } from "@/data/plants";
import {
  formatNumber,
  normalizeLandAreaSquareMeters,
  squareMetersStringFromHectares,
  squareMetersToHectares,
} from "@/utils/area";
import { applyReactionSelection } from "@/utils/reactions";
import {
  debugLandEnvironmentLog,
  fetchLandEnvironmentProfile,
  hasLandCoordinates,
  isEnvironmentFresh,
  LandEnvironmentMap,
  loadLandEnvironmentCache,
  saveLandEnvironmentCache,
} from "@/services/landEnvironment";
import { useAuth } from "./AuthContext";

const STORAGE_KEY = "agrosi.appdata";

export interface NotificationSettings {
  push: boolean;
  weather: boolean;
  news: boolean;
}

interface AppDataState {
  savedNews: string[];
  favoritePlants: string[];
  notifications: NotificationSettings;
  posts: Post[];
  harvests: Harvest[];
  lands: Land[];
  plants: Plant[];
}

interface AppDataContextValue extends AppDataState {
  landEnvironment: LandEnvironmentMap;
  crops: Crop[];
  toggleSavedNews: (id: string) => void;
  isNewsSaved: (id: string) => boolean;
  toggleFavoritePlant: (id: string) => void;
  isPlantFavorite: (id: string) => boolean;
  setNotification: (key: keyof NotificationSettings, value: boolean) => void;
  addPost: (post: {
    author: string;
    text: string;
    region?: string;
    emoji?: string;
    image?: string;
  }) => Promise<void>;
  reactToPost: (postId: string, reaction: ReactionType) => Promise<void>;
  reactToComment: (
    postId: string,
    commentId: string,
    reaction: ReactionType,
  ) => Promise<void>;
  addComment: (
    postId: string,
    comment: { author: string; text: string; parentId?: string },
  ) => Promise<void>;
  addHarvest: (harvest: Omit<Harvest, "id" | "createdAt">) => Promise<void>;
  updateHarvest: (id: string, patch: HarvestPatch) => Promise<void>;
  removeHarvest: (id: string) => Promise<void>;
  addLandByCadastralCode: (cadastralCode: string) => Promise<Land>;
  previewLandByCoordinates: (longitude: number, latitude: number) => Promise<Land>;
  addLandByCoordinates: (longitude: number, latitude: number) => Promise<Land>;
  setLands: (lands: Land[]) => Promise<void>;
  updateLand: (id: string, patch: LandPatch) => Promise<void>;
  removeLand: (id: string) => Promise<void>;
}

/** Fields the land editor can change. Only provided keys are sent to the backend. */
export type LandPatch = Partial<
  Pick<Land, "name" | "region" | "area" | "notes" | "x" | "y">
>;

type StoredAppDataState = Omit<AppDataState, "plants">;

/** Fields the harvest editor can change. Only provided keys are sent to the backend. */
export interface HarvestPatch {
  landId?: string | null;
  field?: string;
  year?: number;
  area?: string;
  plantedDate?: string;
  expectedHarvestDate?: string;
  expectedYield?: string;
  actualYield?: string;
  status?: HarvestStatus;
  notes?: string;
}

interface BackendPlant {
  id: string;
  name_en: string;
  name_ka: string;
  emoji: string;
  category: string;
  season_en: string;
  season_ka: string;
  difficulty: "easy" | "medium" | "hard";
  water: string;
  sunlight: string;
  description_en: string;
  description_ka: string;
  color: string;
  tips: { text_en: string; text_ka: string; position: number }[];
}

interface BackendLand {
  id: string;
  name: string;
  region_id?: string | null;
  region_name?: string | null;
  cadastral_code?: string | null;
  source?: string | null;
  source_id?: string | null;
  source_url?: string | null;
  area_hectares?: number | null;
  notes?: string | null;
  map_x: number;
  map_y: number;
  longitude?: number | null;
  latitude?: number | null;
  boundary?: { longitude: number; latitude: number }[] | null;
}

interface BackendLandCadastralPreview {
  cadastral_code: string;
  name: string;
  region_name?: string | null;
  source_id?: string | null;
  source_url?: string | null;
  area_hectares?: number | null;
  notes?: string | null;
  map_x: number;
  map_y: number;
  longitude?: number | null;
  latitude?: number | null;
  boundary?: { longitude: number; latitude: number }[] | null;
}

interface BackendHarvest {
  id: string;
  plant_id?: string | null;
  land_id?: string | null;
  land_name?: string | null;
  year: number;
  crop_name: string;
  crop_name_ka: string;
  emoji: string;
  color: string;
  area_hectares?: number | null;
  planted_date?: string | null;
  expected_harvest_date?: string | null;
  expected_yield?: string | null;
  actual_yield?: string | null;
  status: HarvestStatus;
  notes?: string | null;
  created_at: string;
}

interface BackendDiscussionComment {
  id: string;
  author: string;
  text: string;
  parent_id?: string | null;
  reactions: Partial<Record<ReactionType, number>>;
  my_reaction?: ReactionType | null;
  replies: BackendDiscussionComment[];
  created_at: string;
  updated_at: string;
}

interface BackendDiscussionPost {
  id: string;
  author: string;
  region?: string | null;
  text: string;
  image_url?: string | null;
  reactions: Partial<Record<ReactionType, number>>;
  my_reaction?: ReactionType | null;
  comments: BackendDiscussionComment[];
  created_at: string;
  updated_at: string;
}

const defaultState: AppDataState = {
  savedNews: [],
  favoritePlants: [],
  notifications: { push: true, weather: true, news: false },
  posts: feedSeed,
  harvests: [],
  lands: [],
  plants: plantSeed,
};

const AppDataContext = createContext<AppDataContextValue | undefined>(
  undefined,
);

function uid(prefix: string) {
  return `${prefix}_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
}

function persistedState(state: AppDataState): StoredAppDataState {
  return {
    savedNews: state.savedNews,
    favoritePlants: state.favoritePlants,
    notifications: state.notifications,
    posts: state.posts,
    harvests: state.harvests,
    lands: state.lands,
  };
}

function parseOptionalNumber(value?: string) {
  const normalized = value?.trim().replace(",", ".");
  if (!normalized || normalized === "-" || normalized === "—") return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function cleanBackendLandNotes(value?: string | null) {
  const cleaned = value?.trim();
  if (!cleaned) return undefined;
  if (cleaned.startsWith("Auto-added from maps.gov.ge cadastral lookup."))
    return undefined;
  return cleaned;
}

function mapBackendPlant(plant: BackendPlant): Plant {
  const local = plantSeed.find((item) => item.id === plant.id);
  const tips = [...plant.tips].sort((a, b) => a.position - b.position);
  return {
    id: plant.id,
    name: plant.name_en,
    nameKa: local?.nameKa ?? plant.name_ka,
    emoji: plant.emoji,
    category: plant.category,
    season: plant.season_en,
    seasonKa: local?.seasonKa ?? plant.season_ka,
    difficulty: plant.difficulty,
    water: plant.water,
    sunlight: plant.sunlight,
    description: plant.description_en,
    descriptionKa: local?.descriptionKa ?? plant.description_ka,
    tips: tips.map((tip) => tip.text_en),
    tipsKa: local?.tipsKa ?? tips.map((tip) => tip.text_ka),
    color: plant.color,
  };
}

function mapBackendLand(land: BackendLand): Land {
  const areaSquareMeters = normalizeLandAreaSquareMeters({
    areaHectares: land.area_hectares,
    boundary: land.boundary,
    cadastralCode: land.cadastral_code,
    source: land.source,
  });
  return {
    id: land.id,
    name: land.name,
    regionId: land.region_id ?? undefined,
    region: land.region_name ?? undefined,
    cadastralCode: land.cadastral_code ?? undefined,
    source: land.source ?? undefined,
    sourceId: land.source_id ?? undefined,
    sourceUrl: land.source_url ?? undefined,
    area: areaSquareMeters ? formatNumber(areaSquareMeters) : "",
    notes: cleanBackendLandNotes(land.notes),
    x: land.map_x,
    y: land.map_y,
    longitude: land.longitude ?? undefined,
    latitude: land.latitude ?? undefined,
    boundary: land.boundary ?? undefined,
  };
}

function mapBackendLandPreview(land: BackendLandCadastralPreview): Land {
  const areaSquareMeters = normalizeLandAreaSquareMeters({
    areaHectares: land.area_hectares,
    boundary: land.boundary,
    cadastralCode: land.cadastral_code,
    source: "maps.gov.ge",
  });
  return {
    id: `preview_${land.cadastral_code}_${Date.now()}`,
    name: land.name,
    region: land.region_name ?? undefined,
    cadastralCode: land.cadastral_code,
    source: "maps.gov.ge",
    sourceId: land.source_id ?? undefined,
    sourceUrl: land.source_url ?? undefined,
    area: areaSquareMeters ? formatNumber(areaSquareMeters) : "",
    notes: cleanBackendLandNotes(land.notes),
    x: land.map_x,
    y: land.map_y,
    longitude: land.longitude ?? undefined,
    latitude: land.latitude ?? undefined,
    boundary: land.boundary ?? undefined,
  };
}

function localPlantForBackendHarvest(harvest: BackendHarvest) {
  return plantSeed.find((plant) => plant.id === harvest.plant_id || plant.name === harvest.crop_name);
}

function toBackendLand(land: Land) {
  return {
    id: land.id,
    name: land.name.trim() || "Land",
    region_id: land.regionId ?? null,
    region_name: land.region?.trim() || null,
    cadastral_code: land.cadastralCode ?? null,
    source: land.source ?? null,
    source_id: land.sourceId ?? null,
    source_url: land.sourceUrl ?? null,
    area_hectares: squareMetersToHectares(parseOptionalNumber(land.area)),
    notes: land.notes?.trim() || null,
    map_x: Math.min(1, Math.max(0, land.x)),
    map_y: Math.min(1, Math.max(0, land.y)),
    longitude: land.longitude ?? null,
    latitude: land.latitude ?? null,
    boundary: land.boundary ?? null,
  };
}

function landPatchToBackend(patch: LandPatch): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  if ("name" in patch) body.name = patch.name?.trim() || "Land";
  if ("region" in patch) body.region_name = patch.region?.trim() || null;
  if ("area" in patch) body.area_hectares = squareMetersToHectares(parseOptionalNumber(patch.area));
  if ("notes" in patch) body.notes = patch.notes?.trim() || null;
  if ("x" in patch && patch.x !== undefined)
    body.map_x = Math.min(1, Math.max(0, patch.x));
  if ("y" in patch && patch.y !== undefined)
    body.map_y = Math.min(1, Math.max(0, patch.y));
  return body;
}

function mapBackendHarvest(harvest: BackendHarvest): Harvest {
  const localPlant = localPlantForBackendHarvest(harvest);
  return {
    id: harvest.id,
    cropId: harvest.plant_id ?? "",
    landId: harvest.land_id ?? undefined,
    year: harvest.year,
    cropName: localPlant?.name ?? harvest.crop_name,
    cropNameKa: localPlant?.nameKa ?? harvest.crop_name_ka,
    emoji: localPlant?.emoji ?? harvest.emoji,
    color: localPlant?.color ?? harvest.color,
    area: squareMetersStringFromHectares(harvest.area_hectares) || "-",
    unit: "sq.m.",
    field: harvest.land_name ?? undefined,
    plantedDate: harvest.planted_date ?? undefined,
    expectedHarvestDate: harvest.expected_harvest_date ?? undefined,
    expectedYield: harvest.expected_yield ?? undefined,
    actualYield: harvest.actual_yield ?? undefined,
    status: harvest.status,
    notes: harvest.notes ?? undefined,
    createdAt: Date.parse(harvest.created_at),
  };
}

function mapBackendDiscussionComment(comment: BackendDiscussionComment): Comment {
  return {
    id: comment.id,
    author: comment.author,
    text: comment.text,
    parentId: comment.parent_id ?? undefined,
    reactions: comment.reactions ?? {},
    myReaction: comment.my_reaction ?? undefined,
    replies: (comment.replies ?? []).map(mapBackendDiscussionComment),
    createdAt: Date.parse(comment.created_at),
  };
}

function mapBackendDiscussionPost(post: BackendDiscussionPost): Post {
  return {
    id: post.id,
    author: post.author,
    region: post.region ?? undefined,
    text: post.text,
    image: post.image_url ?? undefined,
    reactions: post.reactions ?? {},
    myReaction: post.my_reaction ?? undefined,
    comments: (post.comments ?? []).map(mapBackendDiscussionComment),
    likes: post.reactions?.like ?? 0,
    liked: post.my_reaction === "like",
    createdAt: Date.parse(post.created_at),
  };
}

function normalizeComment(comment: Partial<Comment> & { my_reaction?: ReactionType | null }): Comment {
  return {
    id: comment.id ?? uid("c"),
    author: comment.author ?? "Farmer",
    text: comment.text ?? "",
    parentId: comment.parentId,
    reactions: comment.reactions ?? {},
    myReaction: comment.myReaction ?? comment.my_reaction ?? undefined,
    replies: Array.isArray(comment.replies)
      ? comment.replies.map((reply) => normalizeComment(reply))
      : [],
    createdAt: comment.createdAt ?? Date.now(),
  };
}

function normalizePost(post: Partial<Post> & { my_reaction?: ReactionType | null }): Post {
  const reactions = post.reactions ?? { like: post.likes ?? 0 };
  const myReaction = post.myReaction ?? post.my_reaction ?? (post.liked ? "like" : undefined);
  return {
    id: post.id ?? uid("p"),
    author: post.author ?? "Farmer",
    region: post.region,
    emoji: post.emoji,
    text: post.text ?? "",
    textKa: post.textKa,
    image: post.image,
    reactions,
    myReaction,
    likes: reactions.like ?? post.likes ?? 0,
    liked: myReaction === "like",
    comments: Array.isArray(post.comments)
      ? post.comments.map((comment) => normalizeComment(comment))
      : [],
    createdAt: post.createdAt ?? Date.now(),
  };
}

function replacePost(posts: Post[], nextPost: Post) {
  const exists = posts.some((post) => post.id === nextPost.id);
  if (!exists) return [nextPost, ...posts];
  return posts.map((post) => (post.id === nextPost.id ? nextPost : post));
}

function harvestsForExistingLands(harvests: Harvest[], lands: Land[]) {
  const landIds = new Set(lands.map((land) => land.id));
  if (!landIds.size) return [];
  return harvests.filter((harvest) => harvest.landId && landIds.has(harvest.landId));
}

function appendComment(comments: Comment[], parentId: string | undefined, comment: Comment): Comment[] {
  if (!parentId) return [...comments, comment];
  return comments.map((item) =>
    item.id === parentId
      ? { ...item, replies: [...(item.replies ?? []), comment] }
      : { ...item, replies: appendComment(item.replies ?? [], parentId, comment) },
  );
}

function reactToCommentTree(
  comments: Comment[],
  commentId: string,
  reaction: ReactionType,
): Comment[] {
  return comments.map((comment) => {
    if (comment.id === commentId) {
      return { ...comment, ...applyReactionSelection(comment.reactions, comment.myReaction, reaction) };
    }
    return {
      ...comment,
      replies: reactToCommentTree(comment.replies ?? [], commentId, reaction),
    };
  });
}

function imageFormFile(uri: string) {
  const name = uri.split(/[\\/]/).pop()?.split("?")[0] || `post_${Date.now()}.jpg`;
  const lower = name.toLowerCase();
  const type = lower.endsWith(".png")
    ? "image/png"
    : lower.endsWith(".webp")
      ? "image/webp"
      : "image/jpeg";
  return { uri, name, type };
}

function harvestPatchToBackend(patch: HarvestPatch): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  if ("landId" in patch) body.land_id = patch.landId ?? null;
  if ("year" in patch && patch.year !== undefined) body.year = patch.year;
  if ("area" in patch) body.area_hectares = squareMetersToHectares(parseOptionalNumber(patch.area));
  if ("plantedDate" in patch)
    body.planted_date = patch.plantedDate?.trim() || null;
  if ("expectedHarvestDate" in patch)
    body.expected_harvest_date = patch.expectedHarvestDate?.trim() || null;
  if ("expectedYield" in patch)
    body.expected_yield = patch.expectedYield?.trim() || null;
  if ("actualYield" in patch)
    body.actual_yield = patch.actualYield?.trim() || null;
  if ("status" in patch) body.status = patch.status;
  if ("notes" in patch) body.notes = patch.notes?.trim() || null;
  return body;
}

function applyHarvestPatch(harvest: Harvest, patch: HarvestPatch): Harvest {
  return {
    ...harvest,
    ...(patch.landId !== undefined
      ? { landId: patch.landId ?? undefined }
      : {}),
    ...(patch.field !== undefined ? { field: patch.field || undefined } : {}),
    ...(patch.year !== undefined ? { year: patch.year } : {}),
    ...(patch.area !== undefined ? { area: patch.area.trim() || "-" } : {}),
    ...(patch.plantedDate !== undefined
      ? { plantedDate: patch.plantedDate || undefined }
      : {}),
    ...(patch.expectedHarvestDate !== undefined
      ? { expectedHarvestDate: patch.expectedHarvestDate || undefined }
      : {}),
    ...(patch.expectedYield !== undefined
      ? { expectedYield: patch.expectedYield || undefined }
      : {}),
    ...(patch.actualYield !== undefined
      ? { actualYield: patch.actualYield || undefined }
      : {}),
    ...(patch.status !== undefined ? { status: patch.status } : {}),
    ...(patch.notes !== undefined ? { notes: patch.notes || undefined } : {}),
  };
}

/**
 * Groups flat harvests into crops keyed by (cropId, landId), mirroring the
 * backend `/harvests/crops` logic so guest (local) and backend modes match.
 * Records within a crop are newest year first; `current` is this year's record.
 */
function groupCrops(harvests: Harvest[]): Crop[] {
  const thisYear = new Date().getFullYear();
  const groups = new Map<string, Harvest[]>();
  for (const h of harvests) {
    const key = `${h.cropId}__${h.landId ?? ""}`;
    const bucket = groups.get(key);
    if (bucket) bucket.push(h);
    else groups.set(key, [h]);
  }

  const crops: Crop[] = [];
  for (const records of groups.values()) {
    records.sort((a, b) => b.year - a.year);
    const latest = records[0];
    crops.push({
      cropId: latest.cropId,
      landId: latest.landId,
      field: latest.field,
      cropName: latest.cropName,
      cropNameKa: latest.cropNameKa,
      emoji: latest.emoji,
      color: latest.color,
      currentYear: thisYear,
      current: records.find((r) => r.year === thisYear),
      records,
    });
  }

  crops.sort((a, b) => {
    const aCurrent = a.current ? 1 : 0;
    const bCurrent = b.current ? 1 : 0;
    if (aCurrent !== bCurrent) return bCurrent - aCurrent;
    return b.records[0].year - a.records[0].year;
  });
  return crops;
}

/**
 * Normalises data loaded from storage so older saved shapes can't crash the
 * app. Notably, `Post.comments` used to be a number and is now `Comment[]`.
 */
function migrate(state: AppDataState): AppDataState {
  const lands = Array.isArray(state.lands) ? state.lands : [];
  const posts = Array.isArray(state.posts)
    ? state.posts.map((p) => normalizePost(p))
    : defaultState.posts;
  const rawHarvests = Array.isArray(state.harvests)
    ? state.harvests.map((h) => ({
        ...h,
        year: h.year ?? new Date().getFullYear(),
      }))
    : [];
  const harvests = harvestsForExistingLands(rawHarvests, lands);
  return {
    ...state,
    posts,
    harvests,
    lands,
    plants: plantSeed,
  };
}

export function AppDataProvider({ children }: { children: React.ReactNode }) {
  const { user, isLoading, authRequest } = useAuth();
  const [state, setState] = useState<AppDataState>(defaultState);
  const [landEnvironment, setLandEnvironment] = useState<LandEnvironmentMap>({});
  const requestedEnvironment = useRef(new Set<string>());
  const useBackend = !!user && !user.isGuest;

  useEffect(() => {
    (async () => {
      try {
        const stored = await AsyncStorage.getItem(STORAGE_KEY);
        if (stored)
          setState(migrate({ ...defaultState, ...JSON.parse(stored) }));
      } catch {
        // ignore
      }
    })();
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadLandEnvironmentCache().then((cache) => {
      if (!cancelled) setLandEnvironment(cache);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const update = useCallback(
    (updater: (prev: AppDataState) => AppDataState) => {
      setState((prev) => {
        const next = updater(prev);
        AsyncStorage.setItem(
          STORAGE_KEY,
          JSON.stringify(persistedState(next)),
        ).catch(() => {});
        return next;
      });
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;

    apiRequest<BackendPlant[]>("/plants")
      .then((items) => {
        if (!cancelled) {
          setState((prev) => ({ ...prev, plants: items.map(mapBackendPlant) }));
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (isLoading) return;
    if (!user) {
      setState((prev) => ({ ...prev, lands: [], harvests: [] }));
      return;
    }
    if (user.isGuest) return;

    let cancelled = false;

    Promise.all([
      authRequest<BackendLand[]>("/lands"),
      authRequest<BackendHarvest[]>("/harvests"),
    ])
      .then(([lands, harvests]) => {
        if (!cancelled) {
          const nextLands = lands.map(mapBackendLand);
          const nextHarvests = harvestsForExistingLands(harvests.map(mapBackendHarvest), nextLands);
          setState((prev) => ({
            ...prev,
            lands: nextLands,
            harvests: nextHarvests,
          }));
        }
      })
      .catch(() => {});

    authRequest<BackendDiscussionPost[]>("/discussions/posts")
      .then((posts) => {
        if (!cancelled) {
          setState((prev) => ({
            ...prev,
            posts: posts.map(mapBackendDiscussionPost),
          }));
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [authRequest, isLoading, user]);

  useEffect(() => {
    const landsWithCoordinates = state.lands.filter(hasLandCoordinates);
    if (!landsWithCoordinates.length) return;

    let cancelled = false;

    landsWithCoordinates.forEach((land) => {
      if (isEnvironmentFresh(landEnvironment[land.id])) {
        debugLandEnvironmentLog("cache hit", {
          landId: land.id,
          landName: land.name,
          sources: landEnvironment[land.id]?.sources,
          weather: landEnvironment[land.id]?.weather,
          soil: landEnvironment[land.id]?.soil,
          derived: landEnvironment[land.id]?.derived,
        });
        return;
      }
      if (requestedEnvironment.current.has(land.id)) return;
      requestedEnvironment.current.add(land.id);

      fetchLandEnvironmentProfile(land)
        .then((profile) => {
          if (cancelled || !profile) return;
          setLandEnvironment((prev) => {
            const next = { ...prev, [profile.landId]: profile };
            saveLandEnvironmentCache(next);
            return next;
          });
        })
        .catch(() => {})
        .finally(() => {
          requestedEnvironment.current.delete(land.id);
        });
    });

    return () => {
      cancelled = true;
    };
  }, [landEnvironment, state.lands]);

  const toggleSavedNews = useCallback(
    (id: string) =>
      update((prev) => ({
        ...prev,
        savedNews: prev.savedNews.includes(id)
          ? prev.savedNews.filter((n) => n !== id)
          : [id, ...prev.savedNews],
      })),
    [update],
  );

  const toggleFavoritePlant = useCallback(
    (id: string) =>
      update((prev) => ({
        ...prev,
        favoritePlants: prev.favoritePlants.includes(id)
          ? prev.favoritePlants.filter((p) => p !== id)
          : [id, ...prev.favoritePlants],
      })),
    [update],
  );

  const setNotification = useCallback(
    (key: keyof NotificationSettings, value: boolean) =>
      update((prev) => ({
        ...prev,
        notifications: { ...prev.notifications, [key]: value },
      })),
    [update],
  );

  const addPost = useCallback(
    async (post: {
      author: string;
      text: string;
      region?: string;
      emoji?: string;
      image?: string;
    }) => {
      if (useBackend) {
        const formData = new FormData();
        formData.append("text", post.text);
        if (post.region) formData.append("region", post.region);
        if (post.image) {
          formData.append("image", imageFormFile(post.image) as unknown as Blob);
        }

        const saved = await authRequest<BackendDiscussionPost>("/discussions/posts", {
          method: "POST",
          body: formData as unknown as BodyInit,
        });
        const nextPost = mapBackendDiscussionPost(saved);
        setState((prev) => ({ ...prev, posts: replacePost(prev.posts, nextPost) }));
        return;
      }

      update((prev) => ({
        ...prev,
        posts: [
          {
            id: uid("p"),
            author: post.author,
            region: post.region,
            emoji: post.emoji,
            text: post.text,
            image: post.image,
            likes: 0,
            reactions: {},
            comments: [],
            liked: false,
            createdAt: Date.now(),
          },
          ...prev.posts,
        ],
      }));
    },
    [authRequest, update, useBackend],
  );

  const addComment = useCallback(
    async (
      postId: string,
      comment: { author: string; text: string; parentId?: string },
    ) => {
      if (useBackend) {
        const saved = await authRequest<BackendDiscussionPost>(
          `/discussions/posts/${postId}/comments`,
          {
            method: "POST",
            body: JSON.stringify({
              text: comment.text,
              parent_id: comment.parentId ?? null,
            }),
          },
        );
        const nextPost = mapBackendDiscussionPost(saved);
        setState((prev) => ({ ...prev, posts: replacePost(prev.posts, nextPost) }));
        return;
      }

      update((prev) => ({
        ...prev,
        posts: prev.posts.map((p) =>
          p.id === postId
            ? {
                ...p,
                comments: appendComment(p.comments, comment.parentId, {
                  id: uid("c"),
                  author: comment.author,
                  text: comment.text,
                  parentId: comment.parentId,
                  reactions: {},
                  replies: [],
                  createdAt: Date.now(),
                }),
              }
            : p,
        ),
      }));
    },
    [authRequest, update, useBackend],
  );

  const reactToPost = useCallback(
    async (postId: string, reaction: ReactionType) => {
      if (useBackend) {
        const saved = await authRequest<BackendDiscussionPost>(
          `/discussions/posts/${postId}/reactions`,
          {
            method: "POST",
            body: JSON.stringify({ reaction_type: reaction }),
          },
        );
        const nextPost = mapBackendDiscussionPost(saved);
        setState((prev) => ({ ...prev, posts: replacePost(prev.posts, nextPost) }));
        return;
      }

      update((prev) => ({
        ...prev,
        posts: prev.posts.map((p) =>
          p.id === postId
            ? {
                ...p,
                ...applyReactionSelection(p.reactions, p.myReaction, reaction),
              }
            : p,
        ),
      }));
    },
    [authRequest, update, useBackend],
  );

  const reactToComment = useCallback(
    async (postId: string, commentId: string, reaction: ReactionType) => {
      if (useBackend) {
        const saved = await authRequest<BackendDiscussionPost>(
          `/discussions/comments/${commentId}/reactions`,
          {
            method: "POST",
            body: JSON.stringify({ reaction_type: reaction }),
          },
        );
        const nextPost = mapBackendDiscussionPost(saved);
        setState((prev) => ({ ...prev, posts: replacePost(prev.posts, nextPost) }));
        return;
      }

      update((prev) => ({
        ...prev,
        posts: prev.posts.map((p) =>
          p.id === postId
            ? { ...p, comments: reactToCommentTree(p.comments, commentId, reaction) }
            : p,
        ),
      }));
    },
    [authRequest, update, useBackend],
  );

  const addHarvest = useCallback(
    async (harvest: Omit<Harvest, "id" | "createdAt">) => {
      const landId =
        harvest.landId ??
        state.lands.find((land) => land.name === harvest.field)?.id;
      if (!landId || !state.lands.some((land) => land.id === landId)) {
        throw new Error("Add a land before adding a harvest.");
      }

      if (!useBackend) {
        update((prev) => ({
          ...prev,
          harvests: [
            { ...harvest, landId, id: uid("h"), createdAt: Date.now() },
            ...prev.harvests,
          ],
        }));
        return;
      }

      const saved = await authRequest<BackendHarvest>("/harvests", {
        method: "POST",
        body: JSON.stringify({
          plant_id: harvest.cropId,
          land_id: landId ?? null,
          year: harvest.year,
          area_hectares: squareMetersToHectares(parseOptionalNumber(harvest.area)),
          planted_date: harvest.plantedDate || null,
          expected_harvest_date: harvest.expectedHarvestDate || null,
          expected_yield: harvest.expectedYield || null,
          actual_yield: harvest.actualYield || null,
          status: harvest.status,
          notes: harvest.notes || null,
        }),
      });
      const nextHarvest = mapBackendHarvest(saved);
      setState((prev) => ({
        ...prev,
        harvests: [
          nextHarvest,
          ...prev.harvests.filter((item) => item.id !== nextHarvest.id),
        ],
      }));
    },
    [authRequest, state.lands, update, useBackend],
  );

  const updateHarvest = useCallback(
    async (id: string, patch: HarvestPatch) => {
      if ("landId" in patch && !patch.landId) {
        throw new Error("Choose a land for this harvest.");
      }
      if (patch.landId && !state.lands.some((land) => land.id === patch.landId)) {
        throw new Error("Choose an existing land for this harvest.");
      }

      if (!useBackend) {
        update((prev) => ({
          ...prev,
          harvests: prev.harvests.map((h) =>
            h.id === id ? applyHarvestPatch(h, patch) : h,
          ),
        }));
        return;
      }

      const saved = await authRequest<BackendHarvest>(`/harvests/${id}`, {
        method: "PATCH",
        body: JSON.stringify(harvestPatchToBackend(patch)),
      });
      const nextHarvest = mapBackendHarvest(saved);
      setState((prev) => ({
        ...prev,
        harvests: prev.harvests.map((h) => (h.id === id ? nextHarvest : h)),
      }));
    },
    [authRequest, state.lands, update, useBackend],
  );

  const removeHarvest = useCallback(
    async (id: string) => {
      if (useBackend) {
        await authRequest(`/harvests/${id}`, { method: "DELETE" });
        setState((prev) => ({
          ...prev,
          harvests: prev.harvests.filter((h) => h.id !== id),
        }));
        return;
      }
      update((prev) => ({
        ...prev,
        harvests: prev.harvests.filter((h) => h.id !== id),
      }));
    },
    [authRequest, update, useBackend],
  );

  const setLands = useCallback(
    async (lands: Land[]) => {
      if (useBackend) {
        const saved = await authRequest<BackendLand[]>("/lands", {
          method: "PUT",
          body: JSON.stringify({ lands: lands.map(toBackendLand) }),
        });
        const nextLands = saved.map(mapBackendLand);
        setState((prev) => ({
          ...prev,
          lands: nextLands,
          harvests: harvestsForExistingLands(prev.harvests, nextLands),
        }));
        return;
      }
      update((prev) => ({
        ...prev,
        lands,
        harvests: harvestsForExistingLands(prev.harvests, lands),
      }));
    },
    [authRequest, update, useBackend],
  );

  const addLandByCadastralCode = useCallback(
    async (cadastralCode: string) => {
      if (!useBackend) {
        throw new Error("Sign in to add land by cadastral code.");
      }

      const saved = await authRequest<BackendLand>("/lands/cadastral", {
        method: "POST",
        body: JSON.stringify({ cadastral_code: cadastralCode }),
      });
      const nextLand = mapBackendLand(saved);
      setState((prev) => ({
        ...prev,
        lands: [
          nextLand,
          ...prev.lands.filter((land) => land.id !== nextLand.id),
        ],
      }));
      return nextLand;
    },
    [authRequest, useBackend],
  );

  const previewLandByCoordinates = useCallback(
    async (longitude: number, latitude: number) => {
      if (!useBackend) {
        throw new Error("Sign in to identify land by map point.");
      }

      const preview = await authRequest<BackendLandCadastralPreview>("/lands/cadastral/preview-point", {
        method: "POST",
        body: JSON.stringify({ longitude, latitude }),
      });
      return mapBackendLandPreview(preview);
    },
    [authRequest, useBackend],
  );

  const addLandByCoordinates = useCallback(
    async (longitude: number, latitude: number) => {
      if (!useBackend) {
        throw new Error("Sign in to add land from the map.");
      }

      const saved = await authRequest<BackendLand>("/lands/cadastral/point", {
        method: "POST",
        body: JSON.stringify({ longitude, latitude }),
      });
      const nextLand = mapBackendLand(saved);
      setState((prev) => ({
        ...prev,
        lands: [
          nextLand,
          ...prev.lands.filter((land) => land.id !== nextLand.id),
        ],
      }));
      return nextLand;
    },
    [authRequest, useBackend],
  );

  const updateLand = useCallback(
    async (id: string, patch: LandPatch) => {
      if (useBackend) {
        const saved = await authRequest<BackendLand>(`/lands/${id}`, {
          method: "PATCH",
          body: JSON.stringify(landPatchToBackend(patch)),
        });
        const nextLand = mapBackendLand(saved);
        setState((prev) => ({
          ...prev,
          lands: prev.lands.map((l) => (l.id === id ? nextLand : l)),
        }));
        return;
      }
      update((prev) => ({
        ...prev,
        lands: prev.lands.map((l) => (l.id === id ? { ...l, ...patch } : l)),
      }));
    },
    [authRequest, update, useBackend],
  );

  const removeLand = useCallback(
    async (id: string) => {
      if (useBackend) {
        await authRequest(`/lands/${id}`, { method: "DELETE" });
        setState((prev) => ({
          ...prev,
          lands: prev.lands.filter((l) => l.id !== id),
          harvests: prev.harvests.filter((h) => h.landId !== id),
        }));
        setLandEnvironment((prev) => {
          const next = { ...prev };
          delete next[id];
          saveLandEnvironmentCache(next);
          return next;
        });
        return;
      }
      update((prev) => ({
        ...prev,
        lands: prev.lands.filter((l) => l.id !== id),
        harvests: prev.harvests.filter((h) => h.landId !== id),
      }));
      setLandEnvironment((prev) => {
        const next = { ...prev };
        delete next[id];
        saveLandEnvironmentCache(next);
        return next;
      });
    },
    [authRequest, update, useBackend],
  );

  const crops = useMemo(() => groupCrops(state.harvests), [state.harvests]);

  const value = useMemo<AppDataContextValue>(
    () => ({
      ...state,
      landEnvironment,
      crops,
      toggleSavedNews,
      isNewsSaved: (id: string) => state.savedNews.includes(id),
      toggleFavoritePlant,
      isPlantFavorite: (id: string) => state.favoritePlants.includes(id),
      setNotification,
      addPost,
      reactToPost,
      reactToComment,
      addComment,
      addHarvest,
      updateHarvest,
      removeHarvest,
      addLandByCadastralCode,
      previewLandByCoordinates,
      addLandByCoordinates,
      setLands,
      updateLand,
      removeLand,
    }),
    [
      state,
      landEnvironment,
      crops,
      toggleSavedNews,
      toggleFavoritePlant,
      setNotification,
      addPost,
      reactToPost,
      reactToComment,
      addComment,
      addHarvest,
      updateHarvest,
      removeHarvest,
      addLandByCadastralCode,
      previewLandByCoordinates,
      addLandByCoordinates,
      setLands,
      updateLand,
      removeLand,
    ],
  );

  return (
    <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>
  );
}

export function useAppData(): AppDataContextValue {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error("useAppData must be used within AppDataProvider");
  return ctx;
}
