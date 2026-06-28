import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';
import { Plant } from '@/types';
import { radius } from '@/theme/themes';
import { Card } from './Card';
import { ThemedText } from './Themed';

interface PlantCardProps {
  plant: Plant;
  onPress: () => void;
}

export function PlantCard({ plant, onPress }: PlantCardProps) {
  const { theme } = useTheme();
  const { lang } = useLanguage();

  return (
    <Card onPress={onPress} padded={false} style={styles.card}>
      <View style={[styles.iconWrap, { backgroundColor: plant.color + '22' }]}>
        <ThemedText style={styles.emoji}>{plant.emoji}</ThemedText>
      </View>
      <View style={styles.body}>
        <ThemedText variant="subtitle" numberOfLines={1}>
          {lang === 'ka' ? plant.nameKa : plant.name}
        </ThemedText>
        <ThemedText variant="caption" color={theme.colors.textMuted}>
          {plant.category}
        </ThemedText>
        <View style={styles.metaRow}>
          <Ionicons name="sunny-outline" size={13} color={theme.colors.textMuted} />
          <ThemedText variant="caption" color={theme.colors.textMuted} numberOfLines={1}>
            {lang === 'ka' ? plant.seasonKa : plant.season}
          </ThemedText>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { width: '100%', padding: 12 },
  iconWrap: {
    height: 72,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  emoji: { fontSize: 36 },
  body: { gap: 2 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
});
