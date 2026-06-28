import React from "react";
import { StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "@/context/ThemeContext";
import { useLanguage } from "@/context/LanguageContext";
import { weather } from "@/data/weather";
import { radius } from "@/theme/themes";
import { Weather } from "@/types";
import { ThemedText } from "./Themed";

interface WeatherCardProps {
  weatherData?: Weather;
}

export function WeatherCard({ weatherData }: WeatherCardProps) {
  const { isDark } = useTheme();
  const { t, lang } = useLanguage();
  const w = weatherData ?? weather;
  const degree = "\u00B0";

  const gradient: [string, string] = isDark
    ? ["#143A24", "#0E2417"]
    : ["#2FA36B", "#1F9D55"];

  const stats = [
    {
      icon: "water-outline" as const,
      label: t("humidity"),
      value: `${w.humidity}%`,
    },
    {
      icon: "leaf-outline" as const,
      label: t("wind"),
      value: `${w.wind} km/h`,
    },
    {
      icon: "rainy-outline" as const,
      label: t("rain"),
      value: `${w.rainChance}%`,
    },
  ];

  return (
    <LinearGradient
      colors={gradient}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.card}
    >
      <View style={styles.top}>
        <View style={styles.locationRow}>
          <Ionicons name="location-outline" size={16} color="#FFFFFF" />
          <ThemedText variant="label" color="#FFFFFF" style={styles.location}>
            {lang === "ka" ? w.locationKa : w.location}
          </ThemedText>
        </View>
        <ThemedText style={styles.bigEmoji}>{w.emoji}</ThemedText>
      </View>

      <View style={styles.tempRow}>
        <View style={styles.tempValue}>
          <ThemedText color="#FFFFFF" style={styles.tempNumber}>
            {w.temp}
          </ThemedText>
          <ThemedText color="rgba(255,255,255,0.9)" style={styles.tempDegree}>
            {degree}
          </ThemedText>
        </View>
        <View style={styles.condition}>
          <ThemedText variant="subtitle" color="#FFFFFF" numberOfLines={2}>
            {lang === "ka" ? w.conditionKa : w.condition}
          </ThemedText>
          <ThemedText variant="caption" color="rgba(255,255,255,0.85)">
            {t("feelsLike")} {`${w.temp + 1}${degree}`}
          </ThemedText>
        </View>
      </View>

      <View style={styles.statsRow}>
        {stats.map((s) => (
          <View key={s.label} style={styles.stat}>
            <Ionicons name={s.icon} size={16} color="rgba(255,255,255,0.95)" />
            <ThemedText
              color="#FFFFFF"
              style={styles.statValue}
              numberOfLines={1}
            >
              {s.value}
            </ThemedText>
            <ThemedText
              color="rgba(255,255,255,0.75)"
              style={styles.statLabel}
              numberOfLines={1}
            >
              {s.label}
            </ThemedText>
          </View>
        ))}
      </View>

      <View style={styles.forecastRow}>
        {w.forecast.map((d) => (
          <View key={d.day} style={styles.forecastItem}>
            <ThemedText variant="caption" color="rgba(255,255,255,0.8)">
              {lang === "ka" ? d.dayKa : d.day}
            </ThemedText>
            <ThemedText style={styles.forecastEmoji}>{d.emoji}</ThemedText>
            <ThemedText variant="caption" color="#FFFFFF" weight="600">
              {`${d.high}${degree}`}
            </ThemedText>
          </View>
        ))}
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  top: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  locationRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  location: { letterSpacing: 0.2 },
  bigEmoji: { width: 36, fontSize: 28, lineHeight: 34, textAlign: "center" },
  tempRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 4,
    gap: 14,
  },
  tempValue: { flexDirection: "row", alignItems: "flex-start" },
  tempNumber: {
    fontSize: 50,
    lineHeight: 54,
    fontWeight: "800",
    letterSpacing: 0,
  },
  tempDegree: { fontSize: 22, lineHeight: 28, fontWeight: "700", marginTop: 4 },
  condition: { flex: 1, gap: 2 },
  statsRow: {
    flexDirection: "row",
    marginTop: 12,
    gap: 8,
  },
  stat: {
    flex: 1,
    alignItems: "center",
    gap: 2,
    paddingVertical: 1,
    paddingHorizontal: 2,
  },
  statValue: { fontSize: 14, lineHeight: 18, fontWeight: "700" },
  statLabel: { fontSize: 11, lineHeight: 14 },
  forecastRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(255,255,255,0.25)",
  },
  forecastItem: { alignItems: "center", gap: 4, flex: 1 },
  forecastEmoji: {
    width: 24,
    fontSize: 18,
    lineHeight: 22,
    textAlign: "center",
  },
});
