import React from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/context/ThemeContext';
import { ThemedText } from './Themed';

interface SettingRowProps {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value?: string;
  onPress?: () => void;
  toggle?: boolean;
  toggleValue?: boolean;
  onToggle?: (value: boolean) => void;
  badge?: number;
  danger?: boolean;
  iconColor?: string;
}

export function SettingRow({
  icon,
  label,
  value,
  onPress,
  toggle,
  toggleValue,
  onToggle,
  badge,
  danger,
  iconColor,
}: SettingRowProps) {
  const { theme } = useTheme();
  const tint = danger ? theme.colors.danger : iconColor ?? theme.colors.primary;

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress && !toggle}
      style={({ pressed }) => [styles.row, { opacity: pressed && onPress ? 0.6 : 1 }]}
    >
      <View style={[styles.iconWrap, { backgroundColor: tint + '1F' }]}>
        <Ionicons name={icon} size={19} color={tint} />
      </View>
      <ThemedText
        variant="body"
        weight="500"
        color={danger ? theme.colors.danger : theme.colors.text}
        style={styles.label}
      >
        {label}
      </ThemedText>

      {badge !== undefined && badge > 0 && (
        <View style={[styles.badge, { backgroundColor: theme.colors.primary }]}>
          <ThemedText variant="caption" weight="700" color={theme.colors.onPrimary}>
            {badge}
          </ThemedText>
        </View>
      )}

      {value && (
        <ThemedText variant="muted" color={theme.colors.textMuted} style={styles.value}>
          {value}
        </ThemedText>
      )}

      {toggle ? (
        <Switch
          value={toggleValue}
          onValueChange={onToggle}
          trackColor={{ false: theme.colors.border, true: theme.colors.primary }}
          thumbColor="#FFFFFF"
        />
      ) : onPress ? (
        <Ionicons name="chevron-forward" size={18} color={theme.colors.textFaint} />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    gap: 14,
  },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { flex: 1 },
  value: { marginRight: 4 },
  badge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
