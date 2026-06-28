import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@/context/ThemeContext';
import { radius } from '@/theme/themes';
import { ThemedText } from './Themed';

interface ChipProps {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  color?: string;
}

export function Chip({ label, selected, onPress, color }: ChipProps) {
  const { theme } = useTheme();
  const accent = color ?? theme.colors.primary;

  const content = (
    <View
      style={[
        styles.chip,
        {
          backgroundColor: selected ? accent : theme.colors.surfaceAlt,
          borderColor: selected ? accent : theme.colors.border,
        },
      ]}
    >
      <ThemedText
        variant="label"
        color={selected ? theme.colors.onPrimary : theme.colors.textMuted}
      >
        {label}
      </ThemedText>
    </View>
  );

  if (onPress) {
    return (
      <Pressable onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}>
        {content}
      </Pressable>
    );
  }
  return content;
}

const styles = StyleSheet.create({
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
});
