import React from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { Screen, ThemedText, DetailHeader, Card, Chip } from '@/components';
import { useTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';
import { getRegion } from '@/data/regions';
import { radius } from '@/theme/themes';

export default function RegionDetail() {
  const { theme } = useTheme();
  const { t, lang } = useLanguage();
  const { id } = useLocalSearchParams<{ id: string }>();
  const region = getRegion(id);

  if (!region) {
    return (
      <Screen>
        <DetailHeader />
        <ThemedText variant="body">{t('regionNotFound')}</ThemedText>
      </Screen>
    );
  }

  const crops = lang === 'ka' ? region.cropsKa : region.crops;

  const facts = [
    { icon: 'business-outline' as const, label: t('capital'), value: region.capital },
    {
      icon: 'thermometer-outline' as const,
      label: t('climate'),
      value: lang === 'ka' ? region.climateKa : region.climate,
    },
    {
      icon: 'ribbon-outline' as const,
      label: t('specialty'),
      value: lang === 'ka' ? region.specialtyKa : region.specialty,
    },
  ];

  return (
    <Screen scroll>
      <DetailHeader />

      <LinearGradient colors={[region.color + '33', theme.colors.background]} style={styles.hero}>
        <View style={[styles.emojiCircle, { backgroundColor: region.color + '22' }]}>
          <ThemedText style={styles.emoji}>{region.emoji}</ThemedText>
        </View>
        <ThemedText variant="title" center>
          {lang === 'ka' ? region.nameKa : region.name}
        </ThemedText>
      </LinearGradient>

      <View style={styles.facts}>
        {facts.map((f) => (
          <Card key={f.label} style={styles.factCard}>
            <View style={[styles.factIcon, { backgroundColor: region.color + '22' }]}>
              <Ionicons name={f.icon} size={18} color={region.color} />
            </View>
            <View style={styles.factText}>
              <ThemedText variant="caption" color={theme.colors.textMuted}>
                {f.label}
              </ThemedText>
              <ThemedText variant="label">{f.value}</ThemedText>
            </View>
          </Card>
        ))}
      </View>

      <ThemedText variant="body" color={theme.colors.textMuted} style={styles.description}>
        {lang === 'ka' ? region.descriptionKa : region.description}
      </ThemedText>

      <ThemedText variant="heading" style={styles.sectionTitle}>
        {t('mainCrops')}
      </ThemedText>
      <View style={styles.crops}>
        {crops.map((crop) => (
          <Chip key={crop} label={crop} color={region.color} />
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', paddingVertical: 24, borderRadius: radius.lg, marginBottom: 8, gap: 14 },
  emojiCircle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emoji: { fontSize: 48 },
  facts: { gap: 12, marginTop: 12 },
  factCard: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  factIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  factText: { flex: 1, gap: 2 },
  description: { marginTop: 20, lineHeight: 23 },
  sectionTitle: { marginTop: 26, marginBottom: 14 },
  crops: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
