import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { Screen, ThemedText, DetailHeader, Button } from '@/components';
import { useTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';
import { useAppData } from '@/context/AppDataContext';
import { getNews } from '@/data/news';
import { fetchNews, getCachedNews } from '@/api/news';
import { radius } from '@/theme/themes';
import { NewsItem } from '@/types';

export default function NewsDetail() {
  const { theme } = useTheme();
  const { t, lang } = useLanguage();
  const { isNewsSaved, toggleSavedNews } = useAppData();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [remoteItem, setRemoteItem] = useState<NewsItem | undefined>(() => getCachedNews(id));
  const item = remoteItem ?? getNews(id);

  useEffect(() => {
    if (item || !id) return;
    let cancelled = false;
    fetchNews(100)
      .then(() => {
        if (!cancelled) setRemoteItem(getCachedNews(id));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [id, item]);

  if (!item) {
    return (
      <Screen>
        <DetailHeader />
        <ThemedText variant="body">{t('articleNotFound')}</ThemedText>
      </Screen>
    );
  }

  const saved = isNewsSaved(item.id);

  return (
    <Screen scroll>
      <DetailHeader
        right={
          <Ionicons
            name={saved ? 'bookmark' : 'bookmark-outline'}
            size={22}
            color={saved ? theme.colors.primary : theme.colors.text}
            onPress={() => toggleSavedNews(item.id)}
          />
        }
      />

      <View style={[styles.banner, { backgroundColor: item.image + '22', borderColor: item.image + '44' }]}>
        {item.imageUrl ? (
          <Image source={{ uri: item.imageUrl }} style={styles.bannerImage} />
        ) : (
          <ThemedText style={styles.bannerEmoji}>{item.emoji}</ThemedText>
        )}
      </View>

      <View style={styles.metaRow}>
        <View style={[styles.tag, { backgroundColor: item.image + '22' }]}>
          <ThemedText variant="caption" color={item.image} weight="700">
            {lang === 'ka' ? item.tagKa : item.tag}
          </ThemedText>
        </View>
        <ThemedText variant="caption" color={theme.colors.textMuted}>
          {item.source} · {item.date}
        </ThemedText>
      </View>

      <ThemedText variant="title" style={styles.title}>
        {lang === 'ka' ? item.titleKa : item.title}
      </ThemedText>

      <ThemedText variant="subtitle" color={theme.colors.textMuted} style={styles.summary}>
        {lang === 'ka' ? item.summaryKa : item.summary}
      </ThemedText>

      <ThemedText variant="body" color={theme.colors.text} style={styles.body}>
        {lang === 'ka' ? item.bodyKa : item.body}
      </ThemedText>

      <Button
        label={saved ? t('removeNews') : t('saveNews')}
        variant={saved ? 'secondary' : 'primary'}
        icon={saved ? 'bookmark' : 'bookmark-outline'}
        onPress={() => toggleSavedNews(item.id)}
        style={styles.saveBtn}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  banner: {
    height: 140,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    overflow: 'hidden',
  },
  bannerImage: { width: '100%', height: '100%' },
  bannerEmoji: { fontSize: 56 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 18 },
  tag: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  title: { marginTop: 12 },
  summary: { marginTop: 14, lineHeight: 24 },
  body: { marginTop: 14, lineHeight: 25 },
  saveBtn: { marginTop: 26 },
});
