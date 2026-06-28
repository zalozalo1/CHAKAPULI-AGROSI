import React from "react";
import {
  Pressable,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useLanguage } from "@/context/LanguageContext";
import { useTheme } from "@/context/ThemeContext";
import { Land } from "@/types";
import { formatLandArea } from "@/utils/land";
import { LandMapView } from "./LandMapView";
import { ThemedText } from "./Themed";

interface LandMapCardProps {
  land: Land;
  onPress?: () => void;
  onRemove?: () => void;
  style?: StyleProp<ViewStyle>;
}

export function LandMapCard({
  land,
  onPress,
  onRemove,
  style,
}: LandMapCardProps) {
  const { t } = useLanguage();
  const { theme } = useTheme();
  const x = typeof land.x === "number" ? land.x : 0.5;
  const y = typeof land.y === "number" ? land.y : 0.5;
  const title = land.region || land.name;
  const areaLabel = formatLandArea(land, t("hectares"));

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.box,
        { opacity: pressed ? 0.9 : 1 },
        style,
      ]}
    >
      <LandMapView
        x={x}
        y={y}
        latitude={land.latitude}
        longitude={land.longitude}
        boundary={land.boundary}
        zoom={17}
        interactive={false}
        allowFullscreen={false}
        showInlineControls={false}
      />

      {/* Remove */}
      {onRemove && (
        <Pressable
          onPress={(e) => {
            e.stopPropagation?.();
            onRemove();
          }}
          hitSlop={8}
          style={[styles.remove, { backgroundColor: theme.colors.danger }]}
        >
          <Ionicons name="trash-outline" size={15} color="#fff" />
        </Pressable>
      )}

      {/* Label scrim */}
      <LinearGradient
        colors={["transparent", "rgba(0,0,0,0.65)"]}
        style={styles.scrim}
        pointerEvents="none"
      />
      <View style={styles.label} pointerEvents="none">
        <ThemedText
          variant="caption"
          weight="700"
          color="#fff"
          numberOfLines={2}
          style={styles.title}
        >
          {title}
        </ThemedText>
        {areaLabel ? (
          <ThemedText
            variant="caption"
            color="rgba(255,255,255,0.85)"
            numberOfLines={1}
          >
            {areaLabel}
          </ThemedText>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, overflow: "hidden" },
  remove: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "rgba(0,0,0,0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  scrim: { position: "absolute", left: 0, right: 0, bottom: 0, height: 72 },
  label: { position: "absolute", left: 8, right: 8, bottom: 8 },
  title: { lineHeight: 16 },
});
