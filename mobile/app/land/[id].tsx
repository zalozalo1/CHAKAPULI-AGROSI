import React, { useMemo, useState } from "react";
import { Alert, Pressable, StyleSheet, TextInput, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  Button,
  Card,
  DetailHeader,
  Input,
  LandMapView,
  NewsCard,
  PostCard,
  Screen,
  SectionHeader,
  ThemedText,
} from "@/components";
import { useAppData } from "@/context/AppDataContext";
import { useTheme } from "@/context/ThemeContext";
import { useLanguage } from "@/context/LanguageContext";
import { news } from "@/data/news";
import { radius } from "@/theme/themes";
import { formatNumber } from "@/utils/area";
import { formatLandArea, normalizedLandAreaSquareMeters } from "@/utils/land";

export default function LandDetail() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { lands, posts, updateLand } = useAppData();
  const { theme } = useTheme();
  const { t } = useLanguage();
  const router = useRouter();

  const land = lands.find((item) => item.id === id);

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(land?.name ?? "");
  const [region, setRegion] = useState(land?.region ?? "");
  const [area, setArea] = useState(land?.area ?? "");
  const [notes, setNotes] = useState(land?.notes ?? "");
  const [notesFocused, setNotesFocused] = useState(false);
  const [saving, setSaving] = useState(false);

  const relatedPosts = useMemo(() => {
    if (!land?.region) return posts.slice(0, 2);
    const regionPosts = posts.filter((post) => post.region === land.region);
    return (regionPosts.length ? regionPosts : posts).slice(0, 2);
  }, [land?.region, posts]);

  const relatedNews = useMemo(() => news.slice(0, 3), []);

  if (!land) {
    return (
      <Screen scroll>
        <DetailHeader title={t("landDefaultName")} />
        <Card>
          <ThemedText variant="subtitle">{t("landNotFound")}</ThemedText>
          <ThemedText
            variant="muted"
            color={theme.colors.textMuted}
            style={styles.missingText}
          >
            {t("landRemovedHint")}
          </ThemedText>
        </Card>
      </Screen>
    );
  }

  const x = typeof land.x === "number" ? land.x : 0.5;
  const y = typeof land.y === "number" ? land.y : 0.5;
  const areaLabel = formatLandArea(land, t("hectares"));
  const landTitle = land.region || land.name;

  const startEdit = () => {
    const normalizedArea = normalizedLandAreaSquareMeters(land);
    setName(land.name);
    setRegion(land.region ?? "");
    setArea(normalizedArea ? formatNumber(normalizedArea) : "");
    setNotes(land.notes ?? "");
    setEditing(true);
  };

  const save = async () => {
    setSaving(true);
    try {
      await updateLand(land.id, {
        name: name.trim() || land.name,
        region,
        area,
        notes,
      });
      setEditing(false);
    } catch (error) {
      Alert.alert(
        t("editLand"),
        error instanceof Error ? error.message : t("couldNotSaveLand"),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen scroll>
      <DetailHeader
        title={editing ? t("editLand") : landTitle}
        right={
          editing ? null : (
            <Pressable
              onPress={startEdit}
              hitSlop={8}
              style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
            >
              <Ionicons
                name="create-outline"
                size={22}
                color={theme.colors.primary}
              />
            </Pressable>
          )
        }
      />

      <View style={[styles.mapFrame, { borderColor: theme.colors.border }]}>
        <LandMapView
          x={x}
          y={y}
          latitude={land.latitude}
          longitude={land.longitude}
          boundary={land.boundary}
          pinSize="large"
        />
      </View>

      {editing ? (
        <View style={styles.editForm}>
          <Input
            label={t("landNameLabel")}
            value={name}
            onChangeText={setName}
            icon="leaf-outline"
          />
          <Input
            label={t("regionLabel")}
            value={region}
            onChangeText={setRegion}
            icon="location-outline"
          />
          <Input
            label={t("areaLabel")}
            value={area}
            onChangeText={setArea}
            placeholder="500"
            icon="resize-outline"
            keyboardType="decimal-pad"
          />
          <ThemedText
            variant="label"
            color={theme.colors.textMuted}
            style={styles.notesLabel}
          >
            {t("notesField")}
          </ThemedText>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            placeholder={t("landNotesPlaceholder")}
            placeholderTextColor={theme.colors.textFaint}
            multiline
            textAlignVertical="top"
            onFocus={() => setNotesFocused(true)}
            onBlur={() => setNotesFocused(false)}
            style={[
              styles.notesInput,
              {
                backgroundColor: theme.colors.inputBackground,
                borderColor: notesFocused
                  ? theme.colors.primary
                  : theme.colors.border,
                color: theme.colors.text,
              },
            ]}
          />
          <Button
            label={t("editLocation")}
            icon="map-outline"
            variant="secondary"
            onPress={() => router.push("/land-map")}
            style={styles.locationBtn}
          />
          <View style={styles.editActions}>
            <Button
              label={t("cancel")}
              variant="secondary"
              onPress={() => setEditing(false)}
              style={styles.actionHalf}
            />
            <Button
              label={t("saveChanges")}
              icon="checkmark"
              loading={saving}
              onPress={() => void save()}
              style={styles.actionHalf}
            />
          </View>
        </View>
      ) : (
        <>
          <View style={styles.summaryRow}>
            <InfoPill
              icon="location-outline"
              label={t("regionLabel")}
              value={land.region || t("notSet")}
            />
            <InfoPill
              icon="resize-outline"
              label={t("areaLabel")}
              value={areaLabel || t("notSet")}
            />
          </View>
          {land.cadastralCode ? (
            <Card style={styles.cadastralCard}>
              <View
                style={[
                  styles.infoIcon,
                  { backgroundColor: theme.colors.primarySoft },
                ]}
              >
                <Ionicons
                  name="map-outline"
                  size={17}
                  color={theme.colors.primary}
                />
              </View>
              <View style={styles.cadastralText}>
                <ThemedText variant="caption" color={theme.colors.textMuted}>
                  {t("cadastralCodeLabel")}
                </ThemedText>
                <ThemedText
                  variant="label"
                  color={theme.colors.text}
                  numberOfLines={1}
                >
                  {land.cadastralCode}
                </ThemedText>
              </View>
            </Card>
          ) : null}

          <Card style={styles.notesCard}>
            <ThemedText variant="subtitle">{t("fieldNotes")}</ThemedText>
            {land.notes?.trim() ? (
              <ThemedText
                variant="body"
                color={theme.colors.text}
                style={styles.noteText}
              >
                {land.notes.trim()}
              </ThemedText>
            ) : (
              <ThemedText
                variant="muted"
                color={theme.colors.textMuted}
                style={styles.noteText}
              >
                {t("noNotes")}
              </ThemedText>
            )}
          </Card>

          <View style={styles.section}>
            <SectionHeader title={t("postsNearLand")} />
            <View style={styles.list}>
              {relatedPosts.map((post) => (
                <PostCard key={post.id} post={post} />
              ))}
            </View>
          </View>

          <View style={styles.section}>
            <SectionHeader title={t("usefulArticles")} />
            <View style={styles.list}>
              {relatedNews.map((item) => (
                <NewsCard
                  key={item.id}
                  item={item}
                  onPress={() => router.push(`/news/${item.id}`)}
                />
              ))}
            </View>
          </View>
        </>
      )}
    </Screen>
  );
}

function InfoPill({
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
    <Card style={styles.infoPill}>
      <View
        style={[styles.infoIcon, { backgroundColor: theme.colors.primarySoft }]}
      >
        <Ionicons name={icon} size={17} color={theme.colors.primary} />
      </View>
      <ThemedText variant="caption" color={theme.colors.textMuted}>
        {label}
      </ThemedText>
      <ThemedText
        variant="label"
        color={theme.colors.text}
        numberOfLines={2}
        style={styles.infoValue}
      >
        {value}
      </ThemedText>
    </Card>
  );
}

const styles = StyleSheet.create({
  mapFrame: {
    height: 250,
    borderRadius: radius.lg,
    borderWidth: 1,
    overflow: "hidden",
  },
  summaryRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 14,
  },
  infoPill: {
    flex: 1,
    padding: 12,
    gap: 4,
    minHeight: 116,
  },
  infoValue: { lineHeight: 20 },
  infoIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 2,
  },
  cadastralCard: {
    marginTop: 10,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  cadastralText: { flex: 1, gap: 2 },
  editForm: { marginTop: 16, gap: 4 },
  notesLabel: { marginBottom: 10, marginLeft: 4, textTransform: "uppercase" },
  notesInput: {
    minHeight: 96,
    borderRadius: radius.md,
    borderWidth: 1.5,
    padding: 14,
    fontSize: 16,
    lineHeight: 22,
  },
  locationBtn: { marginTop: 14 },
  editActions: { flexDirection: "row", gap: 10, marginTop: 14 },
  actionHalf: { flex: 1 },
  notesCard: { marginTop: 14 },
  noteText: { marginTop: 8, lineHeight: 21 },
  section: { marginTop: 24 },
  list: { gap: 12 },
  missingText: { marginTop: 6 },
});
