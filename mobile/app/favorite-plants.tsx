import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen, ThemedText, DetailHeader, PlantCard } from '@/components';
import { useTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';
import { useAppData } from '@/context/AppDataContext';

export default function FavoritePlants() {
  const { theme } = useTheme();
  const { t } = useLanguage();
  const { plants, favoritePlants } = useAppData();
  const router = useRouter();

  const items = plants.filter((p) => favoritePlants.includes(p.id));

  return (
    <Screen scroll>
      <DetailHeader title={t('favoritePlants')} />
      {items.length === 0 ? (
        <View style={styles.empty}>
          <ThemedText style={styles.emoji}>🌱</ThemedText>
          <ThemedText variant="muted" color={theme.colors.textMuted} center>
            {t('noFavoritePlants')}
          </ThemedText>
        </View>
      ) : (
        <View style={styles.grid}>
          {items.map((plant) => (
            <View key={plant.id} style={styles.gridItem}>
              <PlantCard plant={plant} onPress={() => router.push(`/plant/${plant.id}`)} />
            </View>
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginTop: 4 },
  gridItem: { width: '48%', marginBottom: 12 },
  empty: { alignItems: 'center', paddingVertical: 80, gap: 12 },
  emoji: { fontSize: 48 },
});
