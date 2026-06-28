import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen, ThemedText, DetailHeader, NewsCard } from '@/components';
import { useTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';
import { useAppData } from '@/context/AppDataContext';
import { news } from '@/data/news';

export default function SavedNews() {
  const { theme } = useTheme();
  const { t } = useLanguage();
  const { savedNews } = useAppData();
  const router = useRouter();

  const items = news.filter((n) => savedNews.includes(n.id));

  return (
    <Screen scroll>
      <DetailHeader title={t('savedNews')} />
      {items.length === 0 ? (
        <View style={styles.empty}>
          <ThemedText style={styles.emoji}>🔖</ThemedText>
          <ThemedText variant="muted" color={theme.colors.textMuted} center>
            {t('noSavedNews')}
          </ThemedText>
        </View>
      ) : (
        <View style={styles.list}>
          {items.map((item) => (
            <NewsCard key={item.id} item={item} onPress={() => router.push(`/news/${item.id}`)} />
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { gap: 12, marginTop: 4 },
  empty: { alignItems: 'center', paddingVertical: 80, gap: 12 },
  emoji: { fontSize: 48 },
});
