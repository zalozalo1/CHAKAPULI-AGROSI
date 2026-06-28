import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { Screen, ThemedText, DetailHeader, Card } from '@/components';
import { useTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';
import { getTip } from '@/data/tips';

export default function AdviceDetail() {
  const { theme } = useTheme();
  const { t, lang } = useLanguage();
  const { id } = useLocalSearchParams<{ id: string }>();
  const tip = getTip(id);

  if (!tip) {
    return (
      <Screen>
        <DetailHeader />
        <ThemedText variant="body">{t('tipNotFound')}</ThemedText>
      </Screen>
    );
  }

  return (
    <Screen scroll>
      <DetailHeader />

      <Card style={styles.hero}>
        <View style={[styles.emojiCircle, { backgroundColor: theme.colors.primarySoft }]}>
          <ThemedText style={styles.emoji}>{tip.emoji}</ThemedText>
        </View>
        <View style={styles.metaRow}>
          <View style={[styles.tag, { backgroundColor: theme.colors.primarySoft }]}>
            <ThemedText variant="caption" color={theme.colors.primary} weight="700">
              {tip.category}
            </ThemedText>
          </View>
          <View style={styles.readRow}>
            <Ionicons name="time-outline" size={13} color={theme.colors.textMuted} />
            <ThemedText variant="caption" color={theme.colors.textMuted}>
              {tip.readMinutes} {t('minRead')}
            </ThemedText>
          </View>
        </View>
        <ThemedText variant="title" style={styles.title}>
          {lang === 'ka' ? tip.titleKa : tip.title}
        </ThemedText>
      </Card>

      <ThemedText variant="subtitle" color={theme.colors.primary} style={styles.summary}>
        {lang === 'ka' ? tip.summaryKa : tip.summary}
      </ThemedText>

      <ThemedText variant="body" color={theme.colors.text} style={styles.body}>
        {lang === 'ka' ? tip.bodyKa : tip.body}
      </ThemedText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { gap: 14 },
  emojiCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emoji: { fontSize: 36 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tag: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  readRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  title: { marginTop: 2 },
  summary: { marginTop: 22, lineHeight: 24 },
  body: { marginTop: 14, lineHeight: 25 },
});
