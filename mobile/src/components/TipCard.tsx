import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';
import { Tip } from '@/types';
import { radius } from '@/theme/themes';
import { Card } from './Card';
import { ThemedText } from './Themed';

interface TipCardProps {
  tip: Tip;
  onPress: () => void;
}

export function TipCard({ tip, onPress }: TipCardProps) {
  const { theme } = useTheme();
  const { t, lang } = useLanguage();

  return (
    <Card onPress={onPress} style={styles.card}>
      <View style={styles.row}>
        <View style={[styles.iconWrap, { backgroundColor: theme.colors.primarySoft }]}>
          <ThemedText style={styles.emoji}>{tip.emoji}</ThemedText>
        </View>
        <View style={styles.body}>
          <ThemedText variant="subtitle">{lang === 'ka' ? tip.titleKa : tip.title}</ThemedText>
          <ThemedText variant="muted" color={theme.colors.textMuted} numberOfLines={2}>
            {lang === 'ka' ? tip.summaryKa : tip.summary}
          </ThemedText>
          <View style={styles.metaRow}>
            <Ionicons name="time-outline" size={13} color={theme.colors.primary} />
            <ThemedText variant="caption" color={theme.colors.primary} weight="600">
              {tip.readMinutes} {t('minRead')}
            </ThemedText>
          </View>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: 0 },
  row: { flexDirection: 'row', gap: 14 },
  iconWrap: {
    width: 50,
    height: 50,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emoji: { fontSize: 24 },
  body: { flex: 1, gap: 3 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
});
