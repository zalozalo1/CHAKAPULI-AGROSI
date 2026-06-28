import React, { useEffect, useMemo, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import {
  AppHeader,
  Button,
  Card,
  Input,
  Screen,
  SectionHeader,
  ThemedText,
} from "@/components";
import { ProductCard as ProductCardView } from "@/components/ProductCard";
import { NotesField } from "@/components/HarvestFormFields";
import { useAppData } from "@/context/AppDataContext";
import { useLanguage } from "@/context/LanguageContext";
import { TranslationKey } from "@/i18n/translations";
import { useTheme } from "@/context/ThemeContext";
import { radius } from "@/theme/themes";
import { Crop, Harvest, HarvestStatus, Land, Language, ProductCard } from "@/types";
import { LandEnvironmentMap } from "@/services/landEnvironment";
import {
  buildFarmTreatmentAlerts,
  FarmTreatmentAlert,
  fetchLandSprayForecast,
  LandSprayForecast,
} from "@/services/farmAlerts";
import { searchProductCards } from "@/api/products";
import { formatSquareMeters } from "@/utils/area";
import { normalizedLandAreaSquareMeters } from "@/utils/land";
import { unitLabel } from "@/utils/units";

const areaUnit = (lang: Language) => unitLabel("sqm", lang);

type FarmMode = "overview" | "fields" | "analytics";

type CropItem = {
  crop: Crop;
  harvest: Harvest;
};

type Quantity = {
  amount: number;
  maxAmount?: number;
  unit: string;
};

type FarmAlert = {
  id: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  title: string;
  detail: string;
  harvest: Harvest;
  action: "record" | "edit";
};

type LandSummary = {
  id: string;
  land?: Land;
  title: string;
  subtitle: string;
  area: number;
  plantedArea: number;
  freeArea: number;
  items: CropItem[];
};

const MODE_LABELS: Record<FarmMode, TranslationKey> = {
  overview: "farmOverview",
  fields: "farmFields",
  analytics: "farmAnalytics",
};

const STATUS_LABEL_KEY: Record<
  HarvestStatus,
  "statusPlanned" | "statusGrowing" | "statusHarvested"
> = {
  planned: "statusPlanned",
  growing: "statusGrowing",
  harvested: "statusHarvested",
};

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const CROP_NAME_KA_FALLBACKS: Record<string, string> = {
  grapevine: "ვაზი",
  hazelnut: "თხილი",
  tea: "ჩაი",
  citrus: "ციტრუსი",
  wheat: "ხორბალი",
  tomato: "პომიდორი",
  maize: "სიმინდი",
  blueberry: "მოცვი",
};

function todayStart() {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  return date;
}

function parseDate(value?: string) {
  if (!value) return null;
  const parsed = new Date(`${value}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function daysUntil(value?: string) {
  const target = parseDate(value);
  if (!target) return null;
  return Math.round((target.getTime() - todayStart().getTime()) / MS_PER_DAY);
}

function formatDateLabel(value: string | undefined, lang: Language) {
  const parsed = parseDate(value);
  if (!parsed) return value ?? (lang === "ka" ? "თარიღი არ არის" : "No date");
  return parsed.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

function parseNumber(value?: string) {
  const normalized = value?.trim().replace(",", ".");
  if (!normalized || normalized === "-") return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseQuantity(value?: string): Quantity | null {
  if (!value) return null;
  const match = value.trim().match(/(-?\d+(?:[\.,]\d+)?)(?:\s*[-–]\s*(-?\d+(?:[\.,]\d+)?))?/);
  if (!match) return null;
  const amount = Number(match[1].replace(",", "."));
  if (!Number.isFinite(amount)) return null;
  const maxAmount = match[2] ? Number(match[2].replace(",", ".")) : undefined;
  const unit = value
    .replace(match[0], "")
    .trim()
    .replace(/^[-/:]+/, "")
    .trim();
  return {
    amount,
    maxAmount: maxAmount !== undefined && Number.isFinite(maxAmount) ? maxAmount : undefined,
    unit,
  };
}

function formatNumber(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function sumQuantities(values: (string | undefined)[], lang: Language) {
  const quantities = values
    .map(parseQuantity)
    .filter((item): item is Quantity => item !== null);
  if (!quantities.length) return "-";
  const minTotal = quantities.reduce((sum, item) => sum + item.amount, 0);
  const maxTotal = quantities.some((item) => item.maxAmount !== undefined)
    ? quantities.reduce((sum, item) => sum + (item.maxAmount ?? item.amount), 0)
    : undefined;
  const firstUnit = unitLabel(quantities[0].unit, lang);
  const sameUnit = quantities.every((item) => unitLabel(item.unit, lang) === firstUnit);
  const value =
    maxTotal !== undefined && maxTotal !== minTotal
      ? `${formatNumber(minTotal)}-${formatNumber(maxTotal)}`
      : formatNumber(minTotal);
  return `${value}${sameUnit && firstUnit ? ` ${firstUnit}` : ""}`;
}

function statusColor(status: HarvestStatus, colors: ReturnType<typeof useTheme>["theme"]["colors"]) {
  if (status === "harvested") return colors.success;
  if (status === "growing") return colors.primary;
  return colors.warning;
}

function progressFor(harvest: Harvest) {
  if (harvest.status === "harvested") return 1;
  const planted = parseDate(harvest.plantedDate);
  const expected = parseDate(harvest.expectedHarvestDate);
  if (planted && expected && expected > planted) {
    const raw =
      (todayStart().getTime() - planted.getTime()) /
      (expected.getTime() - planted.getTime());
    return Math.max(0.08, Math.min(0.98, raw));
  }
  if (harvest.status === "growing") return 0.56;
  return 0.18;
}

function dueLabel(harvest: Harvest, lang: Language) {
  const days = daysUntil(harvest.expectedHarvestDate);
  if (days === null) return lang === "ka" ? "მოსალოდნელი თარიღი არ არის" : "No expected date";
  if (harvest.status === "harvested") return lang === "ka" ? "მოსავალი აღრიცხულია" : "Harvest recorded";
  if (days < 0) return lang === "ka" ? `${Math.abs(days)} დღით დაგვიანდა` : `${Math.abs(days)} days late`;
  if (days === 0) return lang === "ka" ? "დღეს არის მოსალოდნელი" : "Due today";
  return lang === "ka" ? `${days} დღეში` : `In ${days} days`;
}

function cropName(harvest: Harvest, lang: Language) {
  if (lang !== "ka") return harvest.cropName;
  const fallback = CROP_NAME_KA_FALLBACKS[harvest.cropId];
  if (fallback && (!harvest.cropNameKa || harvest.cropNameKa === harvest.cropName)) return fallback;
  return harvest.cropNameKa || fallback || harvest.cropName;
}

function buildCropItems(crops: Crop[]) {
  return crops
    .map((crop) => ({ crop, harvest: crop.current ?? crop.records[0] }))
    .filter((item) => Boolean(item.harvest));
}

function buildAlerts(
  items: CropItem[],
  lands: Land[],
  colors: ReturnType<typeof useTheme>["theme"]["colors"],
  lang: Language,
) {
  const alerts: FarmAlert[] = [];
  for (const item of items) {
    const { harvest } = item;
    const days = daysUntil(harvest.expectedHarvestDate);
    if (harvest.status !== "harvested" && days !== null && days < 0) {
      alerts.push({
        id: `${harvest.id}_late`,
        icon: "alert-circle-outline",
        color: colors.danger,
        title: lang === "ka" ? `${cropName(harvest, lang)} დაგვიანდა` : `${cropName(harvest, lang)} is late`,
        detail: lang === "ka"
          ? `მოსალოდნელ თარიღს ${Math.abs(days)} დღით გადასცდა`
          : `${Math.abs(days)} days after expected harvest date`,
        harvest,
        action: "record",
      });
      continue;
    }
    if (harvest.status !== "harvested" && days !== null && days <= 14) {
      alerts.push({
        id: `${harvest.id}_soon`,
        icon: "calendar-number-outline",
        color: colors.warning,
        title: lang === "ka" ? `${cropName(harvest, lang)} მალე მოსაკრეფია` : `${cropName(harvest, lang)} harvest is close`,
        detail: days === 0
          ? (lang === "ka" ? "დღეს არის მოსალოდნელი" : "Expected today")
          : (lang === "ka" ? `${days} დღეშია მოსალოდნელი` : `Expected in ${days} days`),
        harvest,
        action: "record",
      });
    }
    if (!landForHarvest(harvest, lands)) {
      alerts.push({
        id: `${harvest.id}_land`,
        icon: "map-outline",
        color: colors.warning,
        title: lang === "ka" ? `${cropName(harvest, lang)} ნაკვეთს არ უკავშირდება` : `${cropName(harvest, lang)} has no field`,
        detail: lang === "ka"
          ? "მიუთითე მიწა, რომ სტატისტიკა სწორად დალაგდეს"
          : "Assign a land so field analytics stay accurate",
        harvest,
        action: "edit",
      });
    }
    if (!harvest.expectedYield && harvest.status !== "harvested") {
      alerts.push({
        id: `${harvest.id}_expected`,
        icon: "trending-up-outline",
        color: colors.primary,
        title: lang === "ka" ? `${cropName(harvest, lang)} მოსალოდნელი მოსავლის გარეშეა` : `${cropName(harvest, lang)} has no expected yield`,
        detail: lang === "ka"
          ? "დაამატე მიზანი, რომ შემდეგ შედეგს შეადარო"
          : "Add a target to compare harvest performance later",
        harvest,
        action: "edit",
      });
    }
    if (harvest.status === "harvested" && !harvest.actualYield) {
      alerts.push({
        id: `${harvest.id}_actual`,
        icon: "basket-outline",
        color: colors.primary,
        title: lang === "ka" ? `${cropName(harvest, lang)} რეალურ მოსავალს ელოდება` : `${cropName(harvest, lang)} needs actual yield`,
        detail: lang === "ka" ? "აღრიცხე საბოლოო შედეგი სტატისტიკისთვის" : "Record the final yield for analytics",
        harvest,
        action: "record",
      });
    }
  }
  return alerts.slice(0, 6);
}

function landAreaValue(land?: Land) {
  return normalizedLandAreaSquareMeters(land) ?? 0;
}

function groupByLand(items: CropItem[], lands: Land[], lang: Language): LandSummary[] {
  const groups = new Map<string, LandSummary>();
  for (const land of lands) {
    const area = landAreaValue(land);
    const title = land.region || land.name || land.cadastralCode || (lang === "ka" ? "ნაკვეთი" : "Land");
    const code = land.cadastralCode && land.cadastralCode !== title ? land.cadastralCode : undefined;
    groups.set(land.id, {
      id: land.id,
      land,
      title,
      subtitle:
        [code, area ? formatSquareMeters(area, areaUnit(lang)) : undefined].filter(Boolean).join(" - ") ||
        (lang === "ka" ? "ნაკვეთის ფართობი არ არის მითითებული" : "Land area is not set"),
      area,
      plantedArea: 0,
      freeArea: area,
      items: [],
    });
  }
  for (const item of items) {
    const land = landForHarvest(item.harvest, lands);
    const key = land?.id ?? "unassigned";
    const cropArea = parseNumber(item.harvest.area) ?? 0;
    const group = groups.get(key);
    if (group) {
      group.items.push(item);
      group.plantedArea += cropArea;
      group.freeArea = Math.max(0, group.area - group.plantedArea);
      continue;
    }
    const area = landAreaValue(land);
    groups.set(key, {
      id: key,
      land,
      title: land?.region || land?.name || (lang === "ka" ? "მიუთითებელი ნაკვეთი" : "Unassigned land"),
      subtitle: land
        ? [land.cadastralCode, area ? formatSquareMeters(area, areaUnit(lang)) : undefined].filter(Boolean).join(" - ")
        : (lang === "ka" ? "მიწა არჩეული არ არის" : "No land selected"),
      area,
      plantedArea: cropArea,
      freeArea: Math.max(0, area - cropArea),
      items: [item],
    });
  }
  return Array.from(groups.values());
}

function landForHarvest(harvest: Harvest, lands: Land[]) {
  if (harvest.landId) return lands.find((land) => land.id === harvest.landId);
  return lands.length === 1 ? lands[0] : undefined;
}

function formatHarvestArea(harvest: Harvest, lang: Language) {
  const area = parseNumber(harvest.area);
  if (area === null) return harvest.area || "-";
  return formatSquareMeters(area, areaUnit(lang));
}

export default function FarmDashboard() {
  const { theme } = useTheme();
  const { t, lang } = useLanguage();
  const router = useRouter();
  const { crops, lands, landEnvironment, updateHarvest } = useAppData();
  const [mode, setMode] = useState<FarmMode>("overview");
  const [recording, setRecording] = useState<Harvest | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [sprayForecasts, setSprayForecasts] = useState<Record<string, LandSprayForecast>>({});
  const [alertProducts, setAlertProducts] = useState<Record<string, ProductCard[]>>({});

  const items = useMemo(() => buildCropItems(crops), [crops]);
  const activeItems = useMemo(
    () => items.filter((item) => item.harvest.status !== "harvested"),
    [items],
  );
  const alerts = useMemo(() => buildAlerts(items, lands, theme.colors, lang), [items, lands, theme.colors, lang]);
  const fieldGroups = useMemo(() => groupByLand(items, lands, lang), [items, lands, lang]);
  const expectedTotal = useMemo(
    () => sumQuantities(items.map((item) => item.harvest.expectedYield), lang),
    [items, lang],
  );
  const totalArea = useMemo(
    () => items.reduce((sum, item) => sum + (parseNumber(item.harvest.area) ?? 0), 0),
    [items],
  );
  const totalLandArea = useMemo(
    () => lands.reduce((sum, land) => sum + landAreaValue(land), 0),
    [lands],
  );
  const freeLandArea = Math.max(0, totalLandArea - totalArea);
  const openEdit = (harvest: Harvest) => router.push(`/harvest/${harvest.id}`);
  const treatmentAlerts = useMemo(
    () =>
      buildFarmTreatmentAlerts({
        items: items.map((item) => ({
          harvest: item.harvest,
          land: landForHarvest(item.harvest, lands),
        })),
        forecasts: sprayForecasts,
        lang,
      }),
    [items, lands, lang, sprayForecasts],
  );

  useEffect(() => {
    let cancelled = false;
    const landsWithActiveCrops = lands.filter((land) =>
      items.some(
        (item) =>
          item.harvest.status !== "harvested" &&
          landForHarvest(item.harvest, lands)?.id === land.id,
      ),
    );
    landsWithActiveCrops.forEach((land) => {
      if (sprayForecasts[land.id]) return;
      fetchLandSprayForecast(land)
        .then((forecast) => {
          if (cancelled) return;
          setSprayForecasts((prev) => ({ ...prev, [land.id]: forecast }));
        })
        .catch(() => {});
    });
    return () => {
      cancelled = true;
    };
  }, [items, lands, sprayForecasts]);

  useEffect(() => {
    let cancelled = false;
    const searches = Array.from(
      new Map(
        treatmentAlerts
          .filter((alert) => alert.productQuery)
          .map((alert) => [
            `${alert.productIntent ?? "any"}:${alert.productQuery}`,
            { query: alert.productQuery as string, intent: alert.productIntent },
          ]),
      ).entries(),
    );
    searches.forEach(([cacheKey, search]) => {
      if (alertProducts[cacheKey]) return;
      searchProductCards(search.query, 3, search.intent)
        .then((products) => {
          if (cancelled) return;
          setAlertProducts((prev) => ({ ...prev, [cacheKey]: products }));
        })
        .catch(() => {
          if (cancelled) return;
          setAlertProducts((prev) => ({ ...prev, [cacheKey]: [] }));
        });
    });
    return () => {
      cancelled = true;
    };
  }, [alertProducts, treatmentAlerts]);

  const advanceStatus = async (harvest: Harvest) => {
    if (harvest.status === "planned") {
      setSavingId(harvest.id);
      try {
        await updateHarvest(harvest.id, { status: "growing" });
      } catch (error) {
        Alert.alert(
          t("myHarvest"),
          error instanceof Error ? error.message : t("couldNotUpdateCrop"),
        );
      } finally {
        setSavingId(null);
      }
      return;
    }
    setRecording(harvest);
  };

  return (
    <Screen scroll>
      <AppHeader title={t("farm")} subtitle={t("farmSubtitle")} />

      <FarmSummaryStrip
        landCount={lands.length}
        activeCrops={activeItems.length}
        totalLandArea={totalLandArea}
        freeLandArea={freeLandArea}
      />

      <ModeTabs value={mode} onChange={setMode} />

      {items.length === 0 && lands.length === 0 ? (
        <EmptyFarmState
          onAddLand={() => router.push("/land-map")}
        />
      ) : (
        <>
          {mode === "overview" ? (
            <View style={styles.sectionStack}>
              <FarmLandSnapshot groups={fieldGroups} lang={lang} />
              <HarvestAlertPanel
                alerts={alerts}
                onRecord={setRecording}
                onEdit={openEdit}
              />
              <View>
                <SectionHeader title={t("activeCropsSection")} />
                <View style={styles.cropList}>
                  {(activeItems.length ? activeItems : items.slice(0, 3)).length ? (
                    (activeItems.length ? activeItems : items.slice(0, 3)).map((item) => (
                      <CropProgressCard
                        key={item.harvest.id}
                        item={item}
                        lands={lands}
                        lang={lang}
                        saving={savingId === item.harvest.id}
                        onAdvance={advanceStatus}
                        onEdit={openEdit}
                      />
                    ))
                  ) : (
                    <Card style={styles.emptyFieldCard}>
                      <ThemedText variant="muted">
                        {lang === "ka" ? "მოსავალი ჯერ არ არის დამატებული." : "No harvest added yet."}
                      </ThemedText>
                    </Card>
                  )}
                </View>
              </View>
            </View>
          ) : null}

          {mode === "fields" ? (
            <FieldHarvestBoard
              groups={fieldGroups}
              lands={lands}
              lang={lang}
            savingId={savingId}
            onAdvance={advanceStatus}
            onEdit={openEdit}
            onAddCrop={(landId) => router.push({ pathname: "/add-harvest", params: { landId } })}
          />
          ) : null}

          {mode === "analytics" ? (
            <YieldAnalyticsPanel
              items={items}
              lands={lands}
              totalArea={totalArea}
              totalLandArea={totalLandArea}
              freeLandArea={freeLandArea}
              expectedTotal={expectedTotal}
              landEnvironment={landEnvironment}
              treatmentAlerts={treatmentAlerts}
              alertProducts={alertProducts}
              lang={lang}
              onPress={openEdit}
            />
          ) : null}
        </>
      )}

      <RecordHarvestModal
        harvest={recording}
        onClose={() => setRecording(null)}
        onSave={async (harvest, actualYield, notes) => {
          await updateHarvest(harvest.id, {
            actualYield,
            notes,
            status: "harvested",
          });
        }}
      />
    </Screen>
  );
}

function FarmSummaryStrip({
  landCount,
  activeCrops,
  totalLandArea,
  freeLandArea,
}: {
  landCount: number;
  activeCrops: number;
  totalLandArea: number;
  freeLandArea: number;
}) {
  const { theme } = useTheme();
  const { t, lang } = useLanguage();
  return (
    <View style={styles.summaryGrid}>
      <MetricTile
        icon="map-outline"
        label={t("farmFields")}
        value={String(landCount)}
        color={theme.colors.primary}
      />
      <MetricTile
        icon="resize-outline"
        label={t("totalAreaMetric")}
        value={formatSquareMeters(totalLandArea, areaUnit(lang)) || `0 ${areaUnit(lang)}`}
        color={theme.colors.warning}
      />
      <MetricTile
        icon="leaf-outline"
        label={t("activeCropsMetric")}
        value={String(activeCrops)}
        color={theme.colors.primary}
      />
      <MetricTile
        icon="expand-outline"
        label={lang === "ka" ? "თავისუფალი ფართობი" : "Free area"}
        value={formatSquareMeters(freeLandArea, areaUnit(lang)) || `0 ${areaUnit(lang)}`}
        color={theme.colors.success}
      />
    </View>
  );
}

function MetricTile({
  icon,
  label,
  value,
  color,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  color: string;
}) {
  const { theme } = useTheme();
  return (
    <Card style={styles.metricTile}>
      <View style={[styles.metricIcon, { backgroundColor: color + "1F" }]}>
        <Ionicons name={icon} size={18} color={color} />
      </View>
      <ThemedText variant="heading" numberOfLines={2} adjustsFontSizeToFit style={styles.metricValue}>
        {value}
      </ThemedText>
      <ThemedText variant="caption" color={theme.colors.textMuted} numberOfLines={2} style={styles.metricLabel}>
        {label}
      </ThemedText>
    </Card>
  );
}

function ModeTabs({
  value,
  onChange,
}: {
  value: FarmMode;
  onChange: (value: FarmMode) => void;
}) {
  const { theme } = useTheme();
  const { t } = useLanguage();
  const modes: FarmMode[] = ["overview", "fields", "analytics"];
  return (
    <View
      style={[
        styles.modeTabs,
        { backgroundColor: theme.colors.surfaceAlt, borderColor: theme.colors.border },
      ]}
    >
      {modes.map((mode) => {
        const selected = value === mode;
        return (
          <Pressable
            key={mode}
            onPress={() => onChange(mode)}
            style={({ pressed }) => [
              styles.modeTab,
              {
                backgroundColor: selected ? theme.colors.primary : "transparent",
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <ThemedText
              variant="label"
              color={selected ? theme.colors.onPrimary : theme.colors.textMuted}
              numberOfLines={2}
              style={styles.modeTabLabel}
            >
              {t(MODE_LABELS[mode])}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

function HarvestAlertPanel({
  alerts,
  onRecord,
  onEdit,
}: {
  alerts: FarmAlert[];
  onRecord: (harvest: Harvest) => void;
  onEdit: (harvest: Harvest) => void;
}) {
  const { theme } = useTheme();
  const { t } = useLanguage();
  if (!alerts.length) {
    return null;
  }

  return (
    <View>
      <SectionHeader title={t("needsAttention")} />
      <Card style={styles.alertPanel}>
        {alerts.map((alert, index) => (
          <Pressable
            key={alert.id}
            onPress={() =>
              alert.action === "record" ? onRecord(alert.harvest) : onEdit(alert.harvest)
            }
            style={({ pressed }) => [
              styles.alertRow,
              index < alerts.length - 1 && {
                borderBottomColor: theme.colors.border,
                borderBottomWidth: StyleSheet.hairlineWidth,
              },
              { opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <View style={[styles.alertIcon, { backgroundColor: alert.color + "1F" }]}>
              <Ionicons name={alert.icon} size={18} color={alert.color} />
            </View>
            <View style={styles.alertCopy}>
              <ThemedText variant="label" numberOfLines={1}>
                {alert.title}
              </ThemedText>
              <ThemedText variant="caption" color={theme.colors.textMuted} numberOfLines={2}>
                {alert.detail}
              </ThemedText>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.colors.textFaint} />
          </Pressable>
        ))}
      </Card>
    </View>
  );
}

function FarmLandSnapshot({ groups, lang }: { groups: LandSummary[]; lang: Language }) {
  const { theme } = useTheme();
  const visible = groups.slice(0, 3);
  if (!visible.length) return null;
  return (
    <View>
      <SectionHeader title={lang === "ka" ? "ნაკვეთების მოკლე სურათი" : "Land snapshot"} />
      <View style={styles.landSnapshotList}>
        {visible.map((group) => (
          <View key={group.id} style={[styles.landSnapshotRow, { borderColor: theme.colors.border }]}>
            <View style={styles.landSnapshotCopy}>
              <ThemedText variant="label" numberOfLines={1}>
                {group.title}
              </ThemedText>
              <ThemedText variant="caption" color={theme.colors.textMuted} numberOfLines={1}>
                {group.subtitle}
              </ThemedText>
            </View>
            <View style={styles.landSnapshotNumbers}>
              <ThemedText variant="caption" color={theme.colors.textMuted}>
                {lang === "ka" ? "დარგული" : "Planted"}
              </ThemedText>
              <ThemedText variant="label" numberOfLines={1}>
                {formatSquareMeters(group.plantedArea, areaUnit(lang)) || `0 ${areaUnit(lang)}`}
              </ThemedText>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

function FieldHarvestBoard({
  groups,
  lands,
  lang,
  savingId,
  onAdvance,
  onEdit,
  onAddCrop,
}: {
  groups: LandSummary[];
  lands: Land[];
  lang: Language;
  savingId: string | null;
  onAdvance: (harvest: Harvest) => void;
  onEdit: (harvest: Harvest) => void;
  onAddCrop: (landId: string) => void;
}) {
  const { theme } = useTheme();
  return (
    <View style={styles.sectionStack}>
      {groups.map((group) => (
        <View key={group.id} style={styles.landCard}>
          <View style={styles.fieldHeader}>
            <View style={styles.fieldTitleArea}>
              <ThemedText variant="subtitle" numberOfLines={3} style={styles.fieldTitle}>
                {group.title}
              </ThemedText>
              <ThemedText variant="muted" numberOfLines={2} style={styles.fieldSubtitle}>
                {group.subtitle}
              </ThemedText>
            </View>
            <View style={styles.fieldActions}>
              <View style={styles.fieldCount}>
                <ThemedText variant="caption" weight="700">
                  {group.items.length}
                </ThemedText>
              </View>
              {group.land ? (
                <Pressable
                  onPress={() => onAddCrop(group.land!.id)}
                  style={({ pressed }) => [
                    styles.landAddButton,
                    { backgroundColor: theme.colors.primary },
                    { opacity: pressed ? 0.75 : 1 },
                  ]}
                >
                  <Ionicons name="add" size={18} color={theme.colors.onPrimary} />
                  <ThemedText variant="caption" weight="700" color={theme.colors.onPrimary} numberOfLines={1}>
                    {lang === "ka" ? "მოსავალი" : "Harvest"}
                  </ThemedText>
                </Pressable>
              ) : null}
            </View>
          </View>
          <View style={styles.landStatsGrid}>
            <Fact
              icon="resize-outline"
              label={lang === "ka" ? "ფართობი" : "Area"}
              value={formatSquareMeters(group.area, areaUnit(lang)) || "-"}
            />
            <Fact
              icon="leaf-outline"
              label={lang === "ka" ? "დარგული" : "Planted"}
              value={formatSquareMeters(group.plantedArea, areaUnit(lang)) || `0 ${areaUnit(lang)}`}
            />
            <Fact
              icon="expand-outline"
              label={lang === "ka" ? "თავისუფალი" : "Free"}
              value={formatSquareMeters(group.freeArea, areaUnit(lang)) || `0 ${areaUnit(lang)}`}
            />
            <Fact
              icon="grid-outline"
              label={lang === "ka" ? "მოსავალი" : "Harvest"}
              value={String(group.items.length)}
            />
          </View>
          <View style={styles.cropList}>
            {group.items.length ? (
              group.items.map((item) => (
                <CropProgressCard
                  key={item.harvest.id}
                  item={item}
                  lands={lands}
                  lang={lang}
                  saving={savingId === item.harvest.id}
                  onAdvance={onAdvance}
                  onEdit={onEdit}
                />
              ))
            ) : (
              <Card style={styles.emptyFieldCard}>
                <ThemedText variant="muted">
                  {lang === "ka" ? "ამ ნაკვეთზე მოსავალი ჯერ არ არის დამატებული." : "No harvest has been added to this land yet."}
                </ThemedText>
              </Card>
            )}
          </View>
        </View>
      ))}
    </View>
  );
}

function CropProgressCard({
  item,
  lands,
  lang,
  saving,
  onAdvance,
  onEdit,
}: {
  item: CropItem;
  lands: Land[];
  lang: Language;
  saving: boolean;
  onAdvance: (harvest: Harvest) => void;
  onEdit: (harvest: Harvest) => void;
}) {
  const { theme } = useTheme();
  const { t } = useLanguage();
  const { harvest, crop } = item;
  const color = statusColor(harvest.status, theme.colors);
  const progress = progressFor(harvest);
  const nextAction =
    harvest.status === "planned"
      ? t("startGrowing")
      : harvest.status === "growing"
        ? t("record")
        : t("view");

  return (
    <Card style={styles.cropCard}>
      <View style={styles.cropTop}>
        <View style={[styles.cropIcon, { backgroundColor: harvest.color + "20" }]}>
          <ThemedText style={styles.cropEmoji}>{harvest.emoji}</ThemedText>
        </View>
        <View style={styles.cropMain}>
          <ThemedText variant="subtitle" numberOfLines={1}>
            {cropName(harvest, lang)}
          </ThemedText>
          <ThemedText variant="caption" color={theme.colors.textMuted} numberOfLines={1}>
            {crop.field ?? harvest.field ?? t("noField")} - {harvest.year}
          </ThemedText>
        </View>
        <View style={[styles.statusPill, { backgroundColor: color + "20" }]}>
          <View style={[styles.statusDot, { backgroundColor: color }]} />
          <ThemedText variant="caption" color={color} weight="700">
            {t(STATUS_LABEL_KEY[harvest.status])}
          </ThemedText>
        </View>
      </View>

      <View style={styles.progressBlock}>
        <View style={styles.progressLabels}>
          <ThemedText variant="caption" color={theme.colors.textMuted}>
            {dueLabel(harvest, lang)}
          </ThemedText>
          <ThemedText variant="caption" color={theme.colors.textMuted}>
            {Math.round(progress * 100)}%
          </ThemedText>
        </View>
        <View style={[styles.progressTrack, { backgroundColor: theme.colors.surfaceAlt }]}>
          <View
            style={[
              styles.progressFill,
              { backgroundColor: color, width: `${Math.round(progress * 100)}%` },
            ]}
          />
        </View>
      </View>

      <View style={styles.cropFacts}>
        <Fact icon="resize-outline" label={t("areaLabel")} value={formatHarvestArea(harvest, lang)} />
        <Fact
          icon="calendar-number-outline"
          label={t("harvestShort")}
          value={formatDateLabel(harvest.expectedHarvestDate, lang)}
        />
        <Fact icon="trending-up-outline" label={t("expectedShort")} value={harvest.expectedYield ?? "-"} />
        <Fact icon="basket-outline" label={t("actualShort")} value={harvest.actualYield ?? "-"} />
      </View>

      <View style={styles.cropActions}>
        <SmallAction
          label={nextAction}
          icon={harvest.status === "harvested" ? "open-outline" : "checkmark-circle-outline"}
          loading={saving}
          onPress={() =>
            harvest.status === "harvested" ? onEdit(harvest) : onAdvance(harvest)
          }
        />
        <SmallAction
          label={t("editAction")}
          icon="create-outline"
          variant="ghost"
          onPress={() => onEdit(harvest)}
        />
      </View>
    </Card>
  );
}

function Fact({
  icon,
  label,
  value,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
}) {
  const { theme } = useTheme();
  return (
    <View style={styles.factCell}>
      <Ionicons name={icon} size={14} color={theme.colors.textMuted} />
      <ThemedText variant="caption" color={theme.colors.textFaint} numberOfLines={1}>
        {label}
      </ThemedText>
      <ThemedText variant="label" numberOfLines={1} style={styles.factValue}>
        {value}
      </ThemedText>
    </View>
  );
}

function SmallAction({
  label,
  icon,
  variant = "primary",
  loading,
  onPress,
}: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  variant?: "primary" | "secondary" | "ghost";
  loading?: boolean;
  onPress: () => void;
}) {
  const { theme } = useTheme();
  const { t } = useLanguage();
  const background =
    variant === "primary"
      ? theme.colors.primary
      : variant === "secondary"
        ? theme.colors.primarySoft
        : "transparent";
  const color = variant === "primary" ? theme.colors.onPrimary : theme.colors.primary;
  return (
    <Pressable
      onPress={onPress}
      disabled={loading}
      style={({ pressed }) => [
        styles.smallAction,
        {
          backgroundColor: background,
          borderColor: variant === "ghost" ? theme.colors.border : "transparent",
          opacity: loading ? 0.55 : pressed ? 0.75 : 1,
        },
      ]}
    >
      <Ionicons name={icon} size={15} color={color} />
      <ThemedText variant="caption" color={color} weight="700" numberOfLines={1}>
        {loading ? t("saving") : label}
      </ThemedText>
    </Pressable>
  );
}

function YieldAnalyticsPanel({
  items,
  lands,
  totalArea,
  totalLandArea,
  freeLandArea,
  expectedTotal,
  landEnvironment,
  treatmentAlerts,
  alertProducts,
  lang,
  onPress,
}: {
  items: CropItem[];
  lands: Land[];
  totalArea: number;
  totalLandArea: number;
  freeLandArea: number;
  expectedTotal: string;
  landEnvironment: LandEnvironmentMap;
  treatmentAlerts: FarmTreatmentAlert[];
  alertProducts: Record<string, ProductCard[]>;
  lang: Language;
  onPress: (harvest: Harvest) => void;
}) {
  const { theme } = useTheme();
  const { t } = useLanguage();
  const landSummaries = useMemo(() => groupByLand(items, lands, lang), [items, lands, lang]);

  const history = items
    .flatMap((item) => item.crop.records)
    .sort((a, b) => b.year - a.year)
    .slice(0, 8);

  return (
    <View style={styles.sectionStack}>
      <FarmTreatmentAlertsPanel
        alerts={treatmentAlerts}
        productsByQuery={alertProducts}
        lang={lang}
      />

      <SectionHeader title={t("yieldAnalytics")} />
      <View style={styles.analyticsGrid}>
        <Card style={styles.analyticsTile}>
          <ThemedText variant="caption" color={theme.colors.textMuted}>
            {t("totalAreaMetric")}
          </ThemedText>
          <ThemedText variant="heading" numberOfLines={1}>
            {formatSquareMeters(totalLandArea, areaUnit(lang)) || `0 ${areaUnit(lang)}`}
          </ThemedText>
        </Card>
        <Card style={styles.analyticsTile}>
          <ThemedText variant="caption" color={theme.colors.textMuted}>
            {t("plantedAreaMetric")}
          </ThemedText>
          <ThemedText variant="heading" numberOfLines={1}>
            {formatSquareMeters(totalArea, areaUnit(lang)) || `0 ${areaUnit(lang)}`}
          </ThemedText>
        </Card>
        <Card style={styles.analyticsTile}>
          <ThemedText variant="caption" color={theme.colors.textMuted}>
            {lang === "ka" ? "თავისუფალი ფართობი" : "Free area"}
          </ThemedText>
          <ThemedText variant="heading">{formatSquareMeters(freeLandArea, areaUnit(lang)) || `0 ${areaUnit(lang)}`}</ThemedText>
        </Card>
        <Card style={styles.analyticsTile}>
          <ThemedText variant="caption" color={theme.colors.textMuted}>
            {t("expectedShort")}
          </ThemedText>
          <ThemedText variant="heading" numberOfLines={1}>{expectedTotal}</ThemedText>
        </Card>
      </View>

      <EnvironmentStatsPanel groups={landSummaries} landEnvironment={landEnvironment} lang={lang} />

      <LandAnalyticsList groups={landSummaries} lang={lang} />

      <View>
        <SectionHeader title={t("yearHistory")} />
        <Card style={styles.historyCard}>
          {history.map((harvest, index) => (
            <Pressable
              key={harvest.id}
              onPress={() => onPress(harvest)}
              style={({ pressed }) => [
                styles.historyRow,
                index < history.length - 1 && {
                  borderBottomColor: theme.colors.border,
                  borderBottomWidth: StyleSheet.hairlineWidth,
                },
                { opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <View style={styles.historyYear}>
                <ThemedText variant="label">{harvest.year}</ThemedText>
              </View>
              <View style={styles.historyCopy}>
                <ThemedText variant="label" numberOfLines={1}>
                  {cropName(harvest, lang)}
                </ThemedText>
                <ThemedText variant="caption" color={theme.colors.textMuted} numberOfLines={1}>
                  {harvest.field ?? t("noField")}
                </ThemedText>
              </View>
              <View style={styles.historyYield}>
                <ThemedText variant="caption" color={theme.colors.textMuted}>
                  {harvest.actualYield || harvest.expectedYield || "-"}
                </ThemedText>
              </View>
            </Pressable>
          ))}
        </Card>
      </View>
    </View>
  );
}

function alertSeverityColor(
  severity: FarmTreatmentAlert["severity"],
  colors: ReturnType<typeof useTheme>["theme"]["colors"],
) {
  if (severity === "danger") return colors.danger;
  if (severity === "warning") return colors.warning;
  if (severity === "success") return colors.success;
  return colors.primary;
}

function FarmTreatmentAlertsPanel({
  alerts,
  productsByQuery,
  lang,
}: {
  alerts: FarmTreatmentAlert[];
  productsByQuery: Record<string, ProductCard[]>;
  lang: Language;
}) {
  const { theme } = useTheme();
  return (
    <View>
      <SectionHeader title={lang === "ka" ? "გაფრთხილებები" : "Alerts"} />
      {!alerts.length ? (
        <Card style={styles.treatmentAlertCard}>
          <View style={styles.treatmentAlertHeader}>
            <View style={[styles.alertIcon, { backgroundColor: theme.colors.primarySoft }]}>
              <Ionicons name="checkmark-circle-outline" size={20} color={theme.colors.success} />
            </View>
            <View style={styles.alertCopy}>
              <ThemedText variant="subtitle">
                {lang === "ka" ? "სასწრაფო რისკი არ ჩანს" : "No urgent risk detected"}
              </ThemedText>
              <ThemedText variant="caption" color={theme.colors.textMuted} style={styles.alertDetailText}>
                {lang === "ka"
                  ? "ახლა არ ჩანს ძლიერი წვიმის, შეწამვლის ან დაავადების მაღალი რისკი დამატებულ ნაკვეთებზე."
                  : "No high rain, spray-window, or disease-risk alert is visible for the added lands right now."}
              </ThemedText>
            </View>
          </View>
        </Card>
      ) : (
        <View style={styles.treatmentAlertList}>
          {alerts.map((alert) => {
            const color = alertSeverityColor(alert.severity, theme.colors);
            const cacheKey = alert.productQuery
              ? `${alert.productIntent ?? "any"}:${alert.productQuery}`
              : undefined;
            const products = cacheKey ? productsByQuery[cacheKey] : undefined;
            return (
              <Card key={alert.id} style={styles.treatmentAlertCard}>
                <View style={styles.treatmentAlertHeader}>
                  <View style={[styles.alertIcon, { backgroundColor: `${color}1F` }]}>
                    <Ionicons name={alert.icon} size={20} color={color} />
                  </View>
                  <View style={styles.alertCopy}>
                    <ThemedText variant="subtitle" style={styles.alertTitleText}>
                      {alert.title}
                    </ThemedText>
                    <ThemedText variant="caption" color={theme.colors.textMuted} style={styles.alertDetailText}>
                      {alert.detail}
                    </ThemedText>
                  </View>
                </View>
                {alert.productQuery ? (
                  <View style={styles.alertProducts}>
                    <ThemedText variant="caption" color={theme.colors.textMuted}>
                      {lang === "ka" ? "პროდუქტის შესაძლო ვარიანტები" : "Possible product options"}
                    </ThemedText>
                    {products === undefined ? (
                      <ThemedText variant="caption" color={theme.colors.textMuted}>
                        {lang === "ka" ? "იტვირთება..." : "Loading..."}
                      </ThemedText>
                    ) : products.length ? (
                      products.slice(0, 2).map((product) => (
                        <ProductCardView
                          key={`${alert.id}_${product.url}_${product.name}`}
                          product={product}
                          style={styles.alertProductCard}
                        />
                      ))
                    ) : (
                      <ThemedText variant="caption" color={theme.colors.textMuted}>
                        {lang === "ka"
                          ? "ამ მოთხოვნაზე პროდუქტი ბაზაში ვერ მოიძებნა."
                          : "No matching product was found in the database."}
                      </ThemedText>
                    )}
                  </View>
                ) : null}
              </Card>
            );
          })}
        </View>
      )}
    </View>
  );
}

function formatOptionalNumber(value: number | undefined, suffix = "") {
  if (value === undefined || !Number.isFinite(value)) return "-";
  return `${Number.isInteger(value) ? value : value.toFixed(1)}${suffix}`;
}

function sourceLabel(status: "ok" | "error" | "skipped" | undefined, lang: Language) {
  if (status === "ok") return lang === "ka" ? "ჩატვირთულია" : "Loaded";
  if (status === "error") return lang === "ka" ? "ვერ ჩაიტვირთა" : "Failed";
  return lang === "ka" ? "მოლოდინში" : "Pending";
}

function EnvironmentStatsPanel({
  groups,
  landEnvironment,
  lang,
}: {
  groups: LandSummary[];
  landEnvironment: LandEnvironmentMap;
  lang: Language;
}) {
  const { theme } = useTheme();
  const activeProfiles = groups
    .map((group) => (group.land ? landEnvironment[group.land.id] : undefined))
    .filter((profile): profile is LandEnvironmentMap[string] => Boolean(profile));
  const primary = activeProfiles[0];
  return (
    <View>
      <SectionHeader title={lang === "ka" ? "ამინდი და ნიადაგი" : "Weather and soil"} />
      <Card style={styles.environmentCard}>
        <View style={styles.environmentHeader}>
          <View style={[styles.alertIcon, { backgroundColor: theme.colors.primarySoft }]}>
            <Ionicons name="analytics-outline" size={20} color={theme.colors.primary} />
          </View>
          <View style={styles.alertCopy}>
            <ThemedText variant="subtitle">
              {primary
                ? (lang === "ka" ? "მონაცემები მიწის კოორდინატებიდან" : "Data from land coordinates")
                : (lang === "ka" ? "მონაცემები იტვირთება" : "Data is loading")}
            </ThemedText>
            <ThemedText variant="caption" color={theme.colors.textMuted}>
              {primary
                ? (lang === "ka"
                  ? `${primary.range.startDate} - ${primary.range.endDate}`
                  : `${primary.range.startDate} - ${primary.range.endDate}`)
                : (lang === "ka"
                  ? "სტატისტიკა გამოჩნდება როცა მიწას კოორდინატები აქვს."
                  : "Statistics appear when a land has coordinates.")}
            </ThemedText>
          </View>
        </View>
        <View style={styles.environmentGrid}>
          <Fact
            icon="thermometer-outline"
            label={lang === "ka" ? "ტემპერატურა" : "Temperature"}
            value={formatOptionalNumber(primary?.weather?.avgTempC, "°C")}
          />
          <Fact
            icon="rainy-outline"
            label={lang === "ka" ? "ნალექი" : "Rainfall"}
            value={formatOptionalNumber(primary?.weather?.precipitationMm, " მმ")}
          />
          <Fact
            icon="water-outline"
            label={lang === "ka" ? "ტენიანობა" : "Humidity"}
            value={formatOptionalNumber(primary?.weather?.avgHumidity, "%")}
          />
          <Fact
            icon="flask-outline"
            label={lang === "ka" ? "pH" : "pH"}
            value={formatOptionalNumber(primary?.soil?.ph)}
          />
        </View>
        <View style={styles.sourceRow}>
          <ThemedText variant="caption" color={theme.colors.textMuted}>
            Open-Meteo: {sourceLabel(primary?.sources.openMeteo, lang)}
          </ThemedText>
          <ThemedText variant="caption" color={theme.colors.textMuted}>
            NASA: {sourceLabel(primary?.sources.nasaPower, lang)}
          </ThemedText>
          <ThemedText variant="caption" color={theme.colors.textMuted}>
            SoilGrids: {sourceLabel(primary?.sources.soilGrids, lang)}
          </ThemedText>
        </View>
      </Card>
    </View>
  );
}

function LandAnalyticsList({ groups, lang }: { groups: LandSummary[]; lang: Language }) {
  const { theme } = useTheme();
  if (!groups.length) return null;
  return (
    <View>
      <SectionHeader title={lang === "ka" ? "ნაკვეთების სტატისტიკა" : "Land statistics"} />
      <View style={styles.landAnalyticsList}>
        {groups.map((group) => (
          <Card key={group.id} style={styles.landAnalyticsCard}>
            <View style={styles.landAnalyticsHeader}>
              <View style={styles.landAnalyticsTitleArea}>
                <ThemedText variant="subtitle" style={styles.landAnalyticsTitle}>
                  {group.title}
                </ThemedText>
                <ThemedText variant="caption" color={theme.colors.textMuted} style={styles.landAnalyticsSubtitle}>
                  {group.subtitle}
                </ThemedText>
              </View>
              <View style={[styles.landAnalyticsCount, { backgroundColor: theme.colors.primarySoft }]}>
                <ThemedText variant="caption" color={theme.colors.primary} weight="700">
                  {group.items.length} {lang === "ka" ? "მოსავალი" : "harvests"}
                </ThemedText>
              </View>
            </View>
            <View style={styles.landStatsGrid}>
              <Fact
                icon="resize-outline"
                label={lang === "ka" ? "სრული" : "Total"}
                value={formatSquareMeters(group.area, areaUnit(lang)) || "-"}
              />
              <Fact
                icon="leaf-outline"
                label={lang === "ka" ? "დარგული" : "Planted"}
                value={formatSquareMeters(group.plantedArea, areaUnit(lang)) || `0 ${areaUnit(lang)}`}
              />
              <Fact
                icon="expand-outline"
                label={lang === "ka" ? "თავისუფალი" : "Free"}
                value={formatSquareMeters(group.freeArea, areaUnit(lang)) || `0 ${areaUnit(lang)}`}
              />
              <Fact
                icon="basket-outline"
                label={lang === "ka" ? "მოსავალი" : "Expected"}
                value={sumQuantities(group.items.map((item) => item.harvest.expectedYield), lang)}
              />
            </View>
          </Card>
        ))}
      </View>
    </View>
  );
}

function EmptyFarmState({
  onAddLand,
}: {
  onAddLand: () => void;
}) {
  const { theme } = useTheme();
  const { t } = useLanguage();
  return (
    <Card style={styles.emptyState}>
      <View style={[styles.emptyIcon, { backgroundColor: theme.colors.primarySoft }]}>
        <Ionicons name="leaf-outline" size={28} color={theme.colors.primary} />
      </View>
      <ThemedText variant="heading" center>
        {t("buildFarmDashboard")}
      </ThemedText>
      <ThemedText variant="muted" color={theme.colors.textMuted} center>
        {t("buildFarmDashboardHint")}
      </ThemedText>
      <View style={styles.emptyActions}>
        <Button
          label={t("addLand")}
          icon="map-outline"
          variant="secondary"
          onPress={onAddLand}
          style={styles.emptyButton}
        />
      </View>
    </Card>
  );
}

function RecordHarvestModal({
  harvest,
  onClose,
  onSave,
}: {
  harvest: Harvest | null;
  onClose: () => void;
  onSave: (harvest: Harvest, actualYield: string, notes: string) => Promise<void>;
}) {
  const { theme } = useTheme();
  const { t, lang } = useLanguage();
  const [actualYield, setActualYield] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  React.useEffect(() => {
    setActualYield(harvest?.actualYield ?? "");
    setNotes(harvest?.notes ?? "");
  }, [harvest]);

  const save = async () => {
    if (!harvest) return;
    setSaving(true);
    try {
      await onSave(harvest, actualYield.trim(), notes.trim());
      onClose();
    } catch (error) {
      Alert.alert(
        t("myHarvest"),
        error instanceof Error ? error.message : t("couldNotRecordHarvest"),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={!!harvest} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={[styles.modalBackdrop, { backgroundColor: theme.colors.overlay }]}
      >
        <Card style={styles.modalCard}>
          <View style={styles.modalHeader}>
            <View>
              <ThemedText variant="heading">{t("recordHarvest")}</ThemedText>
              {harvest ? (
                <ThemedText variant="muted" color={theme.colors.textMuted}>
                  {cropName(harvest, lang)} - {harvest.field ?? t("noField")}
                </ThemedText>
              ) : null}
            </View>
            <Pressable onPress={onClose} hitSlop={8}>
              <Ionicons name="close" size={22} color={theme.colors.textMuted} />
            </Pressable>
          </View>
          <Input
            label={t("actualYield")}
            value={actualYield}
            onChangeText={setActualYield}
            placeholder={t("actualYieldPlaceholder")}
            icon="basket-outline"
          />
          <NotesField
            label={t("notesField")}
            value={notes}
            onChangeText={setNotes}
            placeholder={t("notesPlaceholder")}
          />
          <View style={styles.modalActions}>
            <Button
              label={t("cancel")}
              variant="secondary"
              onPress={onClose}
              style={styles.modalAction}
            />
            <Button
              label={t("markHarvested")}
              icon="checkmark"
              loading={saving}
              onPress={() => void save()}
              style={styles.modalAction}
            />
          </View>
        </Card>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  summaryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 14,
  },
  metricTile: {
    width: "48%",
    minHeight: 138,
    gap: 10,
  },
  metricIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  metricValue: { fontSize: 19, lineHeight: 25 },
  metricLabel: { lineHeight: 19 },
  modeTabs: {
    flexDirection: "row",
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 4,
    marginBottom: 18,
  },
  addCropButton: { height: 48, marginTop: -4, marginBottom: 18 },
  modeTab: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  modeTabLabel: { textAlign: "center", lineHeight: 18 },
  sectionStack: { gap: 22 },
  cropList: { gap: 12 },
  landSnapshotList: { gap: 10 },
  landSnapshotRow: {
    minHeight: 78,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  landSnapshotCopy: { flex: 1, minWidth: 0 },
  landSnapshotNumbers: { maxWidth: 140, alignItems: "flex-end", gap: 3 },
  landCard: { gap: 14 },
  landStatsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  emptyFieldCard: { paddingVertical: 20, paddingHorizontal: 16 },
  alertPanel: { padding: 0, overflow: "hidden" },
  alertRow: {
    minHeight: 66,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  alertIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  alertCopy: { flex: 1, gap: 3 },
  alertTitleText: { lineHeight: 24 },
  alertDetailText: { lineHeight: 19 },
  treatmentAlertList: { gap: 10 },
  treatmentAlertCard: { gap: 12 },
  treatmentAlertHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  alertProducts: {
    gap: 8,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(0,0,0,0.08)",
  },
  alertProductCard: {
    padding: 9,
  },
  fieldHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: 14,
    gap: 12,
  },
  fieldTitleArea: { flex: 1, minWidth: 0 },
  fieldTitle: { fontSize: 21, lineHeight: 30 },
  fieldSubtitle: { marginTop: 4, lineHeight: 23 },
  fieldActions: {
    alignItems: "flex-end",
    gap: 8,
  },
  fieldCount: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  landAddButton: {
    minHeight: 36,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  cropCard: { gap: 14 },
  cropTop: { flexDirection: "row", alignItems: "center", gap: 11 },
  cropIcon: {
    width: 46,
    height: 46,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  cropEmoji: { fontSize: 24 },
  cropMain: { flex: 1, minWidth: 0 },
  statusPill: {
    minHeight: 28,
    borderRadius: radius.pill,
    paddingHorizontal: 9,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  progressBlock: { gap: 6 },
  progressLabels: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    overflow: "hidden",
  },
  progressFill: { height: 8, borderRadius: 4 },
  cropFacts: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  factCell: {
    width: "48%",
    minHeight: 54,
    gap: 2,
  },
  factValue: { minHeight: 18 },
  cropActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  smallAction: {
    minHeight: 36,
    borderRadius: radius.sm,
    borderWidth: 1,
    paddingHorizontal: 11,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  analyticsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 10,
  },
  analyticsTile: {
    width: "48%",
    minHeight: 88,
    justifyContent: "center",
    gap: 6,
  },
  environmentCard: { gap: 12 },
  environmentHeader: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  environmentGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  sourceRow: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  landAnalyticsList: { gap: 10 },
  landAnalyticsCard: { gap: 12 },
  landAnalyticsHeader: {
    gap: 8,
  },
  landAnalyticsTitleArea: { gap: 3 },
  landAnalyticsTitle: { lineHeight: 25 },
  landAnalyticsSubtitle: { lineHeight: 19 },
  landAnalyticsCount: {
    alignSelf: "flex-start",
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  historyCard: { padding: 0, overflow: "hidden" },
  historyRow: {
    minHeight: 58,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  historyYear: { width: 44 },
  historyCopy: { flex: 1, minWidth: 0 },
  historyYield: { maxWidth: 110, alignItems: "flex-end" },
  emptyState: {
    alignItems: "center",
    gap: 12,
    paddingVertical: 24,
  },
  emptyIcon: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyActions: {
    alignSelf: "stretch",
    gap: 10,
    marginTop: 4,
  },
  emptyButton: { height: 48 },
  modalBackdrop: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: 18,
  },
  modalCard: { gap: 14 },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 12,
  },
  modalActions: {
    flexDirection: "row",
    gap: 10,
  },
  modalAction: { flex: 1 },
});
