import React from "react";
import { Alert, Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import {
  Screen,
  ThemedText,
  AppHeader,
  Avatar,
  Button,
  LandMapCard,
  SectionHeader,
} from "@/components";
import { useTheme } from "@/context/ThemeContext";
import { useLanguage } from "@/context/LanguageContext";
import { useAuth } from "@/context/AuthContext";
import { useAppData } from "@/context/AppDataContext";
import { radius } from "@/theme/themes";

function formatDateLabel(value?: string) {
  if (!value) return "";
  const parsed = new Date(`${value}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export default function Profile() {
  const { theme } = useTheme();
  const { t } = useLanguage();
  const { user, signOut } = useAuth();
  const { lands, removeLand } = useAppData();
  const router = useRouter();
  const displayLocation = user?.currentLocation || user?.region;
  const profileFacts = [
    user?.experience
      ? {
          icon: "ribbon-outline" as const,
          value: `${user.experience} ${t("yearsExperienceShort")}`,
        }
      : null,
    user?.dateOfBirth
      ? {
          icon: "calendar-outline" as const,
          value: formatDateLabel(user.dateOfBirth),
        }
      : null,
  ].filter(Boolean) as { icon: keyof typeof Ionicons.glyphMap; value: string }[];

  const removeLandFromProfile = (id: string) => {
    void removeLand(id).catch((error) =>
      Alert.alert(
        t("myLands"),
        error instanceof Error ? error.message : t("couldNotRemoveLand"),
      ),
    );
  };

  return (
    <Screen scroll>
      <AppHeader title={t("profile")} />

      {/* Profile content — no surrounding box */}
      <View style={styles.profileRow}>
        <Avatar name={user?.name ?? t("guestUser")} uri={user?.avatar} size={66} />
        <View style={styles.profileInfo}>
          <ThemedText variant="heading">
            {user?.isGuest ? t("guestUser") : user?.name}
          </ThemedText>
          {!user?.isGuest && displayLocation && (
            <View style={styles.regionRow}>
              <Ionicons
                name="location-outline"
                size={14}
                color={theme.colors.primary}
              />
              <ThemedText variant="muted" color={theme.colors.textMuted}>
                {displayLocation}
              </ThemedText>
            </View>
          )}
        </View>
        <Pressable
          onPress={() => router.push("/settings")}
          hitSlop={8}
          style={({ pressed }) => [
            styles.gearBtn,
            {
              backgroundColor: theme.colors.surfaceAlt,
              borderColor: theme.colors.border,
              opacity: pressed ? 0.7 : 1,
            },
          ]}
        >
          <Ionicons
            name="settings-outline"
            size={20}
            color={theme.colors.text}
          />
        </Pressable>
      </View>

      <ThemedText
        variant="muted"
        color={user?.bio ? theme.colors.text : theme.colors.textFaint}
        style={styles.bio}
      >
        {user?.bio || t("noBio")}
      </ThemedText>

      {profileFacts.length > 0 && (
        <View style={styles.factRow}>
          {profileFacts.map((fact) => (
            <View
              key={`${fact.icon}_${fact.value}`}
              style={[
                styles.factPill,
                {
                  backgroundColor: theme.colors.surfaceAlt,
                  borderColor: theme.colors.border,
                },
              ]}
            >
              <Ionicons
                name={fact.icon}
                size={14}
                color={theme.colors.primary}
              />
              <ThemedText variant="caption" color={theme.colors.textMuted}>
                {fact.value}
              </ThemedText>
            </View>
          ))}
        </View>
      )}

      {user?.isGuest ? (
        <Button
          label={t("signIn")}
          icon="log-in-outline"
          onPress={signOut}
          style={styles.actionBtn}
        />
      ) : (
        <Button
          label={t("editProfile")}
          icon="create-outline"
          variant="secondary"
          onPress={() => router.push("/edit-profile")}
          style={styles.actionBtn}
        />
      )}

      {/* My lands — full-bleed mini-map tiles */}
      <View style={styles.landsSection}>
        <SectionHeader title={t("myLands")} />
      </View>
      <View style={styles.bleed}>
        <View style={styles.landsGrid}>
          {lands.map((land) => (
            <View
              key={land.id}
              style={[
                styles.landTile,
                { borderColor: theme.colors.background },
              ]}
            >
              <LandMapCard
                land={land}
                onPress={() => router.push(`/land/${land.id}`)}
                onRemove={() => removeLandFromProfile(land.id)}
              />
            </View>
          ))}

          <Pressable
            onPress={() => router.push("/land-map")}
            style={({ pressed }) => [
              styles.landTile,
              styles.addLandTile,
              {
                borderColor: theme.colors.background,
                backgroundColor: theme.colors.primarySoft,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <View
              style={[
                styles.addCircle,
                { backgroundColor: theme.colors.primary },
              ]}
            >
              <Ionicons name="add" size={26} color={theme.colors.onPrimary} />
            </View>
            <ThemedText
              variant="label"
              color={theme.colors.primary}
              style={styles.addLabel}
            >
              {t("addLand")}
            </ThemedText>
          </Pressable>
        </View>
      </View>

    </Screen>
  );
}

const styles = StyleSheet.create({
  profileRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  profileInfo: { flex: 1, gap: 3 },
  regionRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  factRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  factPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  gearBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  bio: { lineHeight: 21, marginTop: 14 },
  actionBtn: { marginTop: 16 },
  landsSection: { marginTop: 26 },
  // Full-bleed mosaic of land maps (cancels the screen's 18px side padding).
  bleed: { marginHorizontal: -18, marginTop: 2 },
  landsGrid: { flexDirection: "row", flexWrap: "wrap" },
  landTile: { width: "50%", height: 132, borderWidth: 1, borderRadius: radius.lg, overflow: "hidden" },
  addLandTile: { alignItems: "center", justifyContent: "center", gap: 8 },
  addCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
  },
  addLabel: { textAlign: "center", paddingHorizontal: 8 },
});
