import React, { useState } from "react";
import { Alert, Pressable, StyleSheet, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import {
  Screen,
  ThemedText,
  DetailHeader,
  Card,
  Avatar,
  Input,
  Button,
} from "@/components";
import { useTheme } from "@/context/ThemeContext";
import { useLanguage } from "@/context/LanguageContext";
import { useAuth } from "@/context/AuthContext";
import { useAppData } from "@/context/AppDataContext";
import { radius } from "@/theme/themes";
import { formatLandArea } from "@/utils/land";

function isValidIsoDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

export default function EditProfile() {
  const { theme } = useTheme();
  const { t } = useLanguage();
  const { user, updateUser, updateAvatar } = useAuth();
  const { lands, removeLand } = useAppData();
  const router = useRouter();

  const [avatar, setAvatar] = useState(user?.avatar);
  const [name, setName] = useState(user?.name ?? "");
  const [phone, setPhone] = useState(user?.phone ?? "");
  const [currentLocation, setCurrentLocation] = useState(
    user?.currentLocation ?? "",
  );
  const [dateOfBirth, setDateOfBirth] = useState(user?.dateOfBirth ?? "");
  const [experience, setExperience] = useState(user?.experience ?? "");
  const [bio, setBio] = useState(user?.bio ?? "");
  const [bioFocused, setBioFocused] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [saving, setSaving] = useState(false);

  const pickAvatar = async () => {
    if (uploadingAvatar) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.75,
    });
    if (result.canceled || !result.assets[0]?.uri) return;

    const nextAvatar = result.assets[0].uri;
    setAvatar(nextAvatar);
    try {
      setUploadingAvatar(true);
      await updateAvatar(nextAvatar);
    } catch (error) {
      setAvatar(user?.avatar);
      Alert.alert(
        t("profilePhoto"),
        error instanceof Error ? error.message : t("uploadPhotoError"),
      );
    } finally {
      setUploadingAvatar(false);
    }
  };

  const save = async () => {
    const normalizedDateOfBirth = dateOfBirth.trim();
    if (
      normalizedDateOfBirth &&
      !isValidIsoDate(normalizedDateOfBirth)
    ) {
      Alert.alert(t("editProfileTitle"), t("dateOfBirthInvalid"));
      return;
    }

    try {
      setSaving(true);
      await updateUser({
        name: name.trim() || user?.name || "Farmer",
        phone: phone.trim(),
        currentLocation: currentLocation.trim(),
        dateOfBirth: normalizedDateOfBirth,
        experience: experience.trim(),
        bio: bio.trim(),
      });
      Alert.alert(t("editProfileTitle"), t("profileUpdated"), [
        { text: t("ok"), onPress: () => router.back() },
      ]);
    } catch (error) {
      Alert.alert(
        t("editProfileTitle"),
        error instanceof Error ? error.message : "Could not update profile.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen scroll>
      <DetailHeader title={t("editProfileTitle")} />

      <ThemedText
        variant="label"
        color={theme.colors.textMuted}
        style={styles.sectionLabel}
      >
        {t("basicInfo")}
      </ThemedText>

      <View style={styles.avatarSection}>
        <Pressable
          onPress={pickAvatar}
          disabled={uploadingAvatar}
          style={({ pressed }) => [
            styles.avatarButton,
            {
              opacity: uploadingAvatar ? 0.55 : pressed ? 0.75 : 1,
            },
          ]}
        >
          <Avatar name={name || user?.name || t("farmer")} uri={avatar} size={82} />
          <View
            style={[
              styles.cameraBadge,
              { backgroundColor: theme.colors.primary },
            ]}
          >
            <Ionicons
              name={uploadingAvatar ? "cloud-upload-outline" : "camera"}
              size={17}
              color={theme.colors.onPrimary}
            />
          </View>
        </Pressable>
        <ThemedText variant="label">{t("profilePhoto")}</ThemedText>
        <ThemedText variant="caption" color={theme.colors.textMuted}>
          {t("changeProfilePhoto")}
        </ThemedText>
      </View>

      <Input
        label={t("fullName")}
        value={name}
        onChangeText={setName}
        icon="person-outline"
        autoCapitalize="words"
      />
      <Input
        label={t("phone")}
        value={phone}
        onChangeText={setPhone}
        icon="call-outline"
        keyboardType="phone-pad"
      />
      <Input
        label={t("currentLocationLabel")}
        value={currentLocation}
        onChangeText={setCurrentLocation}
        placeholder={t("currentLocationPlaceholder")}
        icon="location-outline"
        autoCapitalize="words"
      />
      <Input
        label={t("dateOfBirthLabel")}
        value={dateOfBirth}
        onChangeText={setDateOfBirth}
        placeholder={t("dateOfBirthPlaceholder")}
        icon="calendar-outline"
      />
      <Input
        label={t("experienceLabel")}
        value={experience}
        onChangeText={setExperience}
        placeholder={t("experiencePlaceholder")}
        icon="ribbon-outline"
        keyboardType="number-pad"
      />

      {/* Bio (multiline) */}
      <View style={styles.bioWrap}>
        <ThemedText
          variant="label"
          color={theme.colors.textMuted}
          style={styles.bioLabel}
        >
          {t("bioLabel")}
        </ThemedText>
        <TextInput
          value={bio}
          onChangeText={setBio}
          placeholder={t("bioPlaceholder")}
          placeholderTextColor={theme.colors.textFaint}
          multiline
          textAlignVertical="top"
          onFocus={() => setBioFocused(true)}
          onBlur={() => setBioFocused(false)}
          style={[
            styles.bioInput,
            {
              backgroundColor: theme.colors.inputBackground,
              borderColor: bioFocused
                ? theme.colors.primary
                : theme.colors.border,
              color: theme.colors.text,
            },
          ]}
        />
      </View>

      {/* Lands */}
      <ThemedText
        variant="label"
        color={theme.colors.textMuted}
        style={styles.sectionLabel}
      >
        {t("myLands")}
      </ThemedText>

      {lands.length > 0 && (
        <View style={styles.landsList}>
          {lands.map((land) => {
            const areaLabel = formatLandArea(land, t("hectares"));
            const title = land.region || land.name;
            const code = land.cadastralCode && land.cadastralCode !== title ? land.cadastralCode : null;
            return (
              <Card key={land.id} padded={false} style={styles.landRow}>
                <View
                  style={[
                    styles.pin,
                    { backgroundColor: theme.colors.primarySoft },
                  ]}
                >
                  <Ionicons
                    name="location"
                    size={18}
                    color={theme.colors.primary}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <ThemedText variant="body" weight="600">
                    {title}
                  </ThemedText>
                  <ThemedText variant="caption" color={theme.colors.textMuted}>
                    {[code, areaLabel || null]
                      .filter(Boolean)
                      .join(" · ") || "-"}
                  </ThemedText>
                </View>
                <Pressable
                  onPress={() =>
                    void removeLand(land.id).catch((error) =>
                      Alert.alert(
                        t("myLands"),
                        error instanceof Error
                          ? error.message
                          : t("couldNotRemoveLand"),
                      ),
                    )
                  }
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
            );
          })}
        </View>
      )}

      <Button
        label={t("chooseOnMap")}
        icon="map-outline"
        variant={lands.length > 0 ? "outline" : "primary"}
        onPress={() => router.push("/land-map")}
        style={styles.mapBtn}
      />

      <Button
        label={t("saveChanges")}
        icon="checkmark"
        loading={saving}
        onPress={() => void save()}
        style={styles.saveBtn}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  sectionLabel: {
    marginTop: 14,
    marginBottom: 12,
    marginLeft: 4,
    textTransform: "uppercase",
  },
  avatarSection: { alignItems: "center", gap: 6, marginBottom: 18 },
  avatarButton: { position: "relative" },
  cameraBadge: {
    position: "absolute",
    right: 0,
    bottom: 0,
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  bioWrap: { marginBottom: 16 },
  bioLabel: { marginBottom: 8, marginLeft: 2 },
  bioInput: {
    minHeight: 110,
    borderRadius: radius.md,
    borderWidth: 1.5,
    padding: 14,
    fontSize: 16,
    lineHeight: 22,
  },
  landsList: { gap: 10, marginBottom: 14 },
  landRow: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12 },
  pin: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  mapBtn: { marginTop: 2 },
  saveBtn: { marginTop: 12 },
});
