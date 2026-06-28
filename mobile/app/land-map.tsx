import React, { useState } from "react";
import { Alert, Pressable, StyleSheet, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import {
  Screen,
  ThemedText,
  DetailHeader,
  Card,
  Button,
  InteractiveMap,
  Input,
} from "@/components";
import { useTheme } from "@/context/ThemeContext";
import { useLanguage } from "@/context/LanguageContext";
import { useAuth } from "@/context/AuthContext";
import { useAppData } from "@/context/AppDataContext";
import { Land } from "@/types";
import { radius } from "@/theme/themes";
import { landToLatLon } from "@/utils/mapTiles";

function uid() {
  return `land_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
}

const CADASTRAL_CODE_RE = /^\d{2}(?:\.\d{2}){1,2}(?:\.\d{3}){0,2}$/;

function normalizeCadastralCode(value: string) {
  const cleaned = value.trim().replace(/\s+/g, "");
  if (!cleaned || cleaned.includes(".") || !/^\d+$/.test(cleaned))
    return cleaned;
  return [
    cleaned.slice(0, 2),
    cleaned.slice(2, 4),
    cleaned.slice(4, 6),
    cleaned.slice(6, 9),
    cleaned.slice(9, 12),
  ]
    .filter(Boolean)
    .join(".");
}

export default function LandMap() {
  const { theme } = useTheme();
  const { t } = useLanguage();
  const { user } = useAuth();
  const {
    lands,
    addLandByCadastralCode,
    addLandByCoordinates,
    previewLandByCoordinates,
    setLands,
  } = useAppData();
  const router = useRouter();

  const [pins, setPins] = useState<Land[]>(lands);
  const [pendingPointSaves, setPendingPointSaves] = useState<Record<string, { longitude: number; latitude: number }>>({});
  const [cadastralCode, setCadastralCode] = useState("");
  const [cadastralError, setCadastralError] = useState<string | undefined>();
  const [addingCadastral, setAddingCadastral] = useState(false);
  const [identifyingPoint, setIdentifyingPoint] = useState(false);
  const [saving, setSaving] = useState(false);
  const addManualPin = (x: number, y: number) => {
    setPins((prev) => {
      const id = uid();
      return [
        ...prev,
        {
          id,
          name: `${t("landDefaultName")} ${prev.length + 1}`,
          region: user?.region,
          area: "",
          x,
          y,
        },
      ];
    });
  };

  const addPin = async (x: number, y: number) => {
    const point = landToLatLon(x, y);
    setIdentifyingPoint(true);
    try {
      const preview = await previewLandByCoordinates(point.lon, point.lat);
      setPins((prev) => [
        preview,
        ...prev.filter(
          (item) =>
            item.id !== preview.id &&
            (!preview.cadastralCode || item.cadastralCode !== preview.cadastralCode),
        ),
      ]);
      setPendingPointSaves((prev) => ({
        ...prev,
        [preview.id]: { longitude: point.lon, latitude: point.lat },
      }));
    } catch {
      addManualPin(x, y);
      Alert.alert(t("selectLandsTitle"), t("cadastralPointNotFound"));
    } finally {
      setIdentifyingPoint(false);
    }
  };

  const updatePin = (id: string, patch: Partial<Land>) =>
    setPins((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));

  const removePin = (id: string) => {
    setPins((prev) => prev.filter((p) => p.id !== id));
    setPendingPointSaves((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const addByCadastralCode = async () => {
    const normalized = normalizeCadastralCode(cadastralCode);
    if (!CADASTRAL_CODE_RE.test(normalized)) {
      setCadastralError(t("invalidCadastralCode"));
      return;
    }

    setCadastralError(undefined);
    setAddingCadastral(true);
    try {
      const land = await addLandByCadastralCode(normalized);
      setPins((prev) => [land, ...prev.filter((item) => item.id !== land.id)]);
      setCadastralCode("");
      Alert.alert(t("cadastralCodeLabel"), t("cadastralLandAdded"));
    } catch (error) {
      Alert.alert(
        t("cadastralCodeLabel"),
        error instanceof Error ? error.message : t("couldNotAddLand"),
      );
    } finally {
      setAddingCadastral(false);
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      const savedPins: Land[] = [];
      for (const pin of pins) {
        const pendingPoint = pendingPointSaves[pin.id];
        if (!pendingPoint) {
          savedPins.push(pin);
          continue;
        }
        savedPins.push(await addLandByCoordinates(pendingPoint.longitude, pendingPoint.latitude));
      }
      await setLands(savedPins);
      router.back();
    } catch (error) {
      Alert.alert(
        t("selectLandsTitle"),
        error instanceof Error ? error.message : t("couldNotSaveLands"),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen scroll>
      <DetailHeader
        title={t("selectLandsTitle")}
        right={
          pins.length > 0 ? (
            <Pressable onPress={() => setPins([])} hitSlop={8}>
              <ThemedText variant="label" color={theme.colors.danger}>
                {t("clearPins")}
              </ThemedText>
            </Pressable>
          ) : null
        }
      />

      <ThemedText
        variant="muted"
        color={theme.colors.textMuted}
        style={styles.hint}
      >
        {t("cadastralIntro")}
      </ThemedText>

      {/* Tap-to-pin map */}
      <View style={styles.mapPress}>
        <View style={[styles.map, { borderColor: theme.colors.border }]}>
          <InteractiveMap
            pins={pins.map((pin) => ({
              id: pin.id,
              x: pin.x,
              y: pin.y,
              label: pin.name,
            }))}
            initialX={pins.length ? pins[pins.length - 1].x : 0.5}
            initialY={pins.length ? pins[pins.length - 1].y : 0.5}
            initialZoom={8}
            minZoom={7}
            maxZoom={16}
            editablePins
            centerPicker
            addPinLabel={t("dropPinHere")}
            pinSize="large"
            onAddPin={(x, y) => void addPin(x, y)}
            onRemovePin={removePin}
          />
        </View>
      </View>

      <View style={styles.cadastralPanel}>
        <ThemedText variant="subtitle">{t("addByCadastralCode")}</ThemedText>
        <ThemedText
          variant="muted"
          color={theme.colors.textMuted}
          style={styles.cadastralHint}
        >
          {t("cadastralHint")}
        </ThemedText>
        <Input
          label={t("cadastralCodeLabel")}
          value={cadastralCode}
          onChangeText={(value) => {
            setCadastralCode(value);
            setCadastralError(undefined);
          }}
          placeholder="39.08.26.106"
          icon="map-outline"
          autoCapitalize="none"
          error={cadastralError}
        />
        <Button
          label={t("addCadastralLand")}
          icon="map-outline"
          loading={addingCadastral}
          onPress={() => void addByCadastralCode()}
        />
      </View>

      {/* Selected lands list */}
      <ThemedText
        variant="label"
        color={theme.colors.textMuted}
        style={styles.listLabel}
      >
        {t("selectedLands")} · {pins.length}
      </ThemedText>

      {pins.length === 0 ? (
        <ThemedText
          variant="muted"
          color={theme.colors.textFaint}
          style={styles.empty}
        >
          {t("noLands")}
        </ThemedText>
      ) : (
        <View style={styles.list}>
          {pins.map((pin, i) => (
            <Card key={pin.id} style={styles.row}>
              <View
                style={[
                  styles.rowPin,
                  { backgroundColor: theme.colors.primary },
                ]}
              >
                <ThemedText
                  variant="caption"
                  weight="800"
                  color={theme.colors.onPrimary}
                >
                  {i + 1}
                </ThemedText>
              </View>
              <View style={styles.rowFields}>
                {pin.cadastralCode ? (
                  <View
                    style={[
                      styles.cadastralBadge,
                      { backgroundColor: theme.colors.primarySoft },
                    ]}
                  >
                    <Ionicons
                      name="checkmark-circle-outline"
                      size={15}
                      color={theme.colors.primary}
                    />
                    <ThemedText
                      variant="caption"
                      color={theme.colors.primary}
                      weight="800"
                    >
                      {t("cadastralPreviewFound")}
                    </ThemedText>
                  </View>
                ) : null}
                <TextInput
                  value={pin.name}
                  onChangeText={(v) => updatePin(pin.id, { name: v })}
                  placeholder={t("landNameLabel")}
                  placeholderTextColor={theme.colors.textFaint}
                  style={[styles.nameInput, { color: theme.colors.text }]}
                />
                {pin.cadastralCode ? (
                  <ThemedText variant="caption" color={theme.colors.textMuted}>
                    {t("cadastralCodeLabel")}: {pin.cadastralCode}
                  </ThemedText>
                ) : null}
                <View
                  style={[
                    styles.areaField,
                    {
                      borderColor: theme.colors.border,
                      backgroundColor: theme.colors.inputBackground,
                    },
                  ]}
                >
                  <TextInput
                    value={pin.area}
                    onChangeText={(v) => updatePin(pin.id, { area: v })}
                    placeholder={t("areaLabel")}
                    placeholderTextColor={theme.colors.textFaint}
                    keyboardType="decimal-pad"
                    style={[styles.areaInput, { color: theme.colors.text }]}
                  />
                  <ThemedText variant="caption" color={theme.colors.textMuted}>
                    {t("hectares")}
                  </ThemedText>
                </View>
                <TextInput
                  value={pin.notes}
                  onChangeText={(v) => updatePin(pin.id, { notes: v })}
                  placeholder={t("landNotesPlaceholder")}
                  placeholderTextColor={theme.colors.textFaint}
                  multiline
                  style={[
                    styles.notesInput,
                    {
                      color: theme.colors.text,
                      borderColor: theme.colors.border,
                      backgroundColor: theme.colors.inputBackground,
                    },
                  ]}
                />
              </View>
              <Pressable
                onPress={() => removePin(pin.id)}
                hitSlop={8}
                style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
              >
                <Ionicons
                  name="trash-outline"
                  size={18}
                  color={theme.colors.danger}
                />
              </Pressable>
            </Card>
          ))}
        </View>
      )}

      <Button
        label={t("saveLands")}
        icon="checkmark"
        loading={saving || identifyingPoint}
        onPress={() => void save()}
        style={styles.saveBtn}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  hint: { marginBottom: 14, lineHeight: 20 },
  cadastralPanel: { marginBottom: 18, gap: 8 },
  cadastralHint: { lineHeight: 20 },
  mapPress: { marginBottom: 18 },
  map: {
    height: 280,
    borderRadius: radius.lg,
    borderWidth: 1,
    overflow: "hidden",
  },
  listLabel: { marginBottom: 10, marginLeft: 4, textTransform: "uppercase" },
  empty: { marginBottom: 16 },
  list: { gap: 10, marginBottom: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  rowPin: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  rowFields: { flex: 1, gap: 8 },
  cadastralBadge: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  nameInput: { fontSize: 15, fontWeight: "600", padding: 0 },
  areaField: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.sm,
    borderWidth: 1,
  },
  areaInput: { fontSize: 14, minWidth: 44, padding: 0 },
  notesInput: {
    fontSize: 14,
    minHeight: 38,
    borderRadius: radius.sm,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  saveBtn: { marginTop: 14 },
});
