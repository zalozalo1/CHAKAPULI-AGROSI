import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';
import { Region } from '@/types';
import { radius } from '@/theme/themes';
import { Card } from './Card';
import { ThemedText } from './Themed';

interface RegionCardProps {
  region: Region;
  onPress: () => void;
}

export function RegionCard({ region, onPress }: RegionCardProps) {
  const { theme } = useTheme();
  const { lang } = useLanguage();

  return (
    <Card onPress={onPress} style={styles.card}>
      <View style={styles.row}>
        <View style={[styles.iconWrap, { backgroundColor: region.color + '22' }]}>
          <ThemedText style={styles.emoji}>{region.emoji}</ThemedText>
        </View>
        <View style={styles.body}>
          <ThemedText variant="subtitle">{lang === 'ka' ? region.nameKa : region.name}</ThemedText>
          <View style={styles.metaRow}>
            <Ionicons name="business-outline" size={13} color={theme.colors.textMuted} />
            <ThemedText variant="caption" color={theme.colors.textMuted}>
              {region.capital}
            </ThemedText>
          </View>
          <ThemedText variant="caption" color={region.color} weight="600" style={styles.specialty}>
            {lang === 'ka' ? region.specialtyKa : region.specialty}
          </ThemedText>
        </View>
        <Ionicons name="chevron-forward" size={20} color={theme.colors.textFaint} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  iconWrap: {
    width: 54,
    height: 54,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emoji: { fontSize: 28 },
  body: { flex: 1, gap: 2 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  specialty: { marginTop: 2 },
});
