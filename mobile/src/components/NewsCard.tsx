import React from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';
import { useAppData } from '@/context/AppDataContext';
import { NewsItem } from '@/types';
import { radius } from '@/theme/themes';
import { Card } from './Card';
import { ThemedText } from './Themed';

interface NewsCardProps {
  item: NewsItem;
  onPress: () => void;
}

export function NewsCard({ item, onPress }: NewsCardProps) {
  const { theme } = useTheme();
  const { t, lang } = useLanguage();
  const { isNewsSaved, toggleSavedNews } = useAppData();
  const saved = isNewsSaved(item.id);

  return (
    <Card onPress={onPress} padded={false} style={styles.card}>
      <View style={styles.row}>
        <View style={[styles.thumb, { backgroundColor: item.image + '22', borderColor: item.image + '55' }]}>
          {item.imageUrl ? (
            <Image source={{ uri: item.imageUrl }} style={styles.thumbImage} />
          ) : (
            <ThemedText style={styles.emoji}>{item.emoji}</ThemedText>
          )}
        </View>
        <View style={styles.content}>
          <View style={styles.metaRow}>
            <View style={[styles.tag, { backgroundColor: item.image + '22' }]}>
              <ThemedText variant="caption" color={item.image} weight="700">
                {lang === 'ka' ? item.tagKa : item.tag}
              </ThemedText>
            </View>
            <ThemedText variant="caption" color={theme.colors.textFaint}>
              {item.source}
            </ThemedText>
          </View>
          <ThemedText variant="subtitle" numberOfLines={2} style={styles.title}>
            {lang === 'ka' ? item.titleKa : item.title}
          </ThemedText>
          <ThemedText variant="muted" color={theme.colors.textMuted} numberOfLines={2}>
            {lang === 'ka' ? item.summaryKa : item.summary}
          </ThemedText>
        </View>
      </View>

      <Pressable
        onPress={(e) => {
          e.stopPropagation?.();
          toggleSavedNews(item.id);
        }}
        hitSlop={8}
        style={({ pressed }) => [
          styles.saveBtn,
          {
            backgroundColor: saved ? theme.colors.primarySoft : theme.colors.surfaceAlt,
            borderColor: saved ? theme.colors.primary : theme.colors.border,
            opacity: pressed ? 0.7 : 1,
          },
        ]}
      >
        <Ionicons
          name={saved ? 'bookmark' : 'bookmark-outline'}
          size={16}
          color={saved ? theme.colors.primary : theme.colors.textMuted}
        />
        <ThemedText
          variant="caption"
          weight="600"
          color={saved ? theme.colors.primary : theme.colors.textMuted}
        >
          {saved ? t('removeNews') : t('saveNews')}
        </ThemedText>
      </Pressable>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: 14 },
  row: { flexDirection: 'row', gap: 12 },
  thumb: {
    width: 56,
    height: 56,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    overflow: 'hidden',
  },
  thumbImage: { width: '100%', height: '100%' },
  emoji: { fontSize: 26 },
  content: { flex: 1 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  tag: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.sm },
  title: { marginBottom: 4 },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
});
