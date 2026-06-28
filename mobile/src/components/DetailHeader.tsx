import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useTheme } from '@/context/ThemeContext';
import { ThemedText } from './Themed';

interface DetailHeaderProps {
  title?: string;
  right?: React.ReactNode;
}

export function DetailHeader({ title, right }: DetailHeaderProps) {
  const { theme } = useTheme();
  const router = useRouter();

  return (
    <View style={styles.row}>
      <Pressable
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
        hitSlop={8}
        style={({ pressed }) => [
          styles.iconBtn,
          {
            backgroundColor: theme.colors.surfaceAlt,
            borderColor: theme.colors.border,
            opacity: pressed ? 0.7 : 1,
          },
        ]}
      >
        <Ionicons name="chevron-back" size={22} color={theme.colors.text} />
      </Pressable>

      {title && (
        <ThemedText variant="subtitle" numberOfLines={1} style={styles.title}>
          {title}
        </ThemedText>
      )}

      <View style={styles.right}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 8,
    paddingBottom: 12,
    gap: 12,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { flex: 1 },
  right: { minWidth: 40, alignItems: 'flex-end' },
});
