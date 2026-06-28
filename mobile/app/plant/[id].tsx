import React from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { Screen, ThemedText, DetailHeader, Card, Button } from '@/components';
import { useTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';
import { useAppData } from '@/context/AppDataContext';
import { radius } from '@/theme/themes';

export default function PlantDetail() {
  const { theme } = useTheme();
  const { t, lang } = useLanguage();
  const { plants, isPlantFavorite, toggleFavoritePlant } = useAppData();
  const { id } = useLocalSearchParams<{ id: string }>();
  const plant = plants.find((item) => item.id === id);

  if (!plant) {
    return (
      <Screen>
        <DetailHeader />
        <ThemedText variant="body">{t('plantNotFound')}</ThemedText>
      </Screen>
    );
  }

  const favorite = isPlantFavorite(plant.id);
  const difficultyLabel = t(plant.difficulty);
  const tipList = lang === 'ka' ? plant.tipsKa : plant.tips;

  const facts = [
    { icon: 'calendar-outline' as const, label: t('season'), value: lang === 'ka' ? plant.seasonKa : plant.season },
    { icon: 'speedometer-outline' as const, label: t('difficulty'), value: difficultyLabel },
    { icon: 'water-outline' as const, label: t('water'), value: plant.water },
    { icon: 'sunny-outline' as const, label: t('sunlight'), value: plant.sunlight },
  ];

  return (
    <Screen scroll>
      <DetailHeader />

      <LinearGradient
        colors={[plant.color + '33', theme.colors.background]}
        style={styles.hero}
      >
        <View style={[styles.emojiCircle, { backgroundColor: plant.color + '22' }]}>
          <ThemedText style={styles.emoji}>{plant.emoji}</ThemedText>
        </View>
        <ThemedText variant="title" center style={styles.name}>
          {lang === 'ka' ? plant.nameKa : plant.name}
        </ThemedText>
        <View style={[styles.categoryBadge, { backgroundColor: plant.color + '22' }]}>
          <ThemedText variant="label" color={plant.color}>
            {plant.category}
          </ThemedText>
        </View>
      </LinearGradient>

      <View style={styles.factGrid}>
        {facts.map((f) => (
          <Card key={f.label} style={styles.factCard}>
            <Ionicons name={f.icon} size={20} color={theme.colors.primary} />
            <ThemedText variant="caption" color={theme.colors.textMuted} style={styles.factLabel}>
              {f.label}
            </ThemedText>
            <ThemedText variant="label" numberOfLines={1}>
              {f.value}
            </ThemedText>
          </Card>
        ))}
      </View>

      <ThemedText variant="body" color={theme.colors.textMuted} style={styles.description}>
        {lang === 'ka' ? plant.descriptionKa : plant.description}
      </ThemedText>

      <ThemedText variant="heading" style={styles.sectionTitle}>
        {t('growingTips')}
      </ThemedText>
      <View style={styles.tips}>
        {tipList.map((tip, i) => (
          <Card key={i} style={styles.tipRow}>
            <View style={[styles.tipNum, { backgroundColor: theme.colors.primarySoft }]}>
              <ThemedText variant="label" color={theme.colors.primary}>
                {i + 1}
              </ThemedText>
            </View>
            <ThemedText variant="body" style={styles.tipText}>
              {tip}
            </ThemedText>
          </Card>
        ))}
      </View>

      <Button
        label={favorite ? t('removeFavorite') : t('addFavorite')}
        variant={favorite ? 'secondary' : 'primary'}
        icon={favorite ? 'heart' : 'heart-outline'}
        onPress={() => toggleFavoritePlant(plant.id)}
        style={styles.favBtn}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', paddingVertical: 24, borderRadius: radius.lg, marginBottom: 8 },
  emojiCircle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  emoji: { fontSize: 48 },
  name: { marginBottom: 10 },
  categoryBadge: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: radius.pill },
  factGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 12,
  },
  factCard: { width: '47%', gap: 4 },
  factLabel: { marginTop: 4 },
  description: { marginTop: 20, lineHeight: 23 },
  sectionTitle: { marginTop: 26, marginBottom: 14 },
  tips: { gap: 10 },
  tipRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  tipNum: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tipText: { flex: 1 },
  favBtn: { marginTop: 24 },
});
