import React from "react";
import { StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useLanguage } from "@/context/LanguageContext";
import { useTheme } from "@/context/ThemeContext";
import { radius } from "@/theme/themes";
import { Button } from "./Button";
import { Card } from "./Card";
import { ThemedText } from "./Themed";

interface HarvestEstimateCardProps {
  suggestedDate?: string;
  suggestedDateLabel?: string;
  suggestedYield?: string;
  note?: string;
  onUseDate: () => void;
  onUseYield: () => void;
}

export function HarvestEstimateCard({
  suggestedDate,
  suggestedDateLabel,
  suggestedYield,
  note,
  onUseDate,
  onUseYield,
}: HarvestEstimateCardProps) {
  const { theme } = useTheme();
  const { t } = useLanguage();

  if (!suggestedDateLabel && !suggestedDate && !suggestedYield) return null;

  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <View style={[styles.icon, { backgroundColor: theme.colors.primarySoft }]}>
          <Ionicons name="sparkles-outline" size={18} color={theme.colors.primary} />
        </View>
        <View style={styles.copy}>
          <ThemedText variant="label">{t("systemSuggestion")}</ThemedText>
          {note ? (
            <ThemedText variant="caption" color={theme.colors.textMuted}>
              {note}
            </ThemedText>
          ) : null}
        </View>
      </View>

      {suggestedDateLabel || suggestedDate ? (
        <View style={styles.row}>
          <View style={styles.suggestionCopy}>
            <ThemedText variant="caption" color={theme.colors.textMuted}>
              {t("suggestedHarvestWindow")}
            </ThemedText>
            <ThemedText variant="label">{suggestedDateLabel ?? suggestedDate}</ThemedText>
          </View>
          {suggestedDate ? (
            <Button
              label={t("useSuggestion")}
              variant="secondary"
              onPress={onUseDate}
              style={styles.useButton}
            />
          ) : null}
        </View>
      ) : null}

      {suggestedYield ? (
        <View style={styles.row}>
          <View style={styles.suggestionCopy}>
            <ThemedText variant="caption" color={theme.colors.textMuted}>
              {t("suggestedYield")}
            </ThemedText>
            <ThemedText variant="label">{suggestedYield}</ThemedText>
          </View>
          <Button label={t("useSuggestion")} variant="secondary" onPress={onUseYield} style={styles.useButton} />
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12, marginBottom: 16 },
  header: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  icon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  copy: { flex: 1, gap: 2 },
  row: {
    minHeight: 76,
    borderRadius: radius.md,
    alignItems: "stretch",
    gap: 10,
  },
  suggestionCopy: { gap: 4 },
  useButton: { minHeight: 46, height: 46, paddingHorizontal: 14 },
});
