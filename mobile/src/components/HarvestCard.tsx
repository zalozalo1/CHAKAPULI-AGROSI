import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';
import { Harvest } from '@/types';
import { radius } from '@/theme/themes';
import { formatQuantity } from '@/utils/units';
import { Card } from './Card';
import { ThemedText } from './Themed';

interface HarvestCardProps {
  harvest: Harvest;
  /** Past-year records for the same crop, newest first. Renders a history strip. */
  history?: Harvest[];
  onPress?: () => void;
  onRemove?: () => void;
}

const STATUS_KEY = {
  planned: 'statusPlanned',
  growing: 'statusGrowing',
  harvested: 'statusHarvested',
} as const;

export function HarvestCard({ harvest, history, onPress, onRemove }: HarvestCardProps) {
  const { theme } = useTheme();
  const { t, lang } = useLanguage();
  const name = lang === 'ka' ? harvest.cropNameKa : harvest.cropName;
  const pastRecords = (history ?? []).filter((item) => item.id !== harvest.id);
  const statusColor =
    harvest.status === 'harvested'
      ? theme.colors.success
      : harvest.status === 'growing'
        ? theme.colors.primary
        : theme.colors.warning;

  return (
    <Card style={styles.card} onPress={onPress}>
      <View style={styles.top}>
        <View style={[styles.emojiWrap, { backgroundColor: harvest.color + '22', borderColor: harvest.color + '55' }]}>
          <ThemedText style={styles.emoji}>{harvest.emoji}</ThemedText>
        </View>
        {onRemove && (
          <Pressable onPress={onRemove} hitSlop={8} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
            <Ionicons name="close-circle" size={20} color={theme.colors.textFaint} />
          </Pressable>
        )}
      </View>

      <View style={styles.nameRow}>
        <ThemedText variant="subtitle" numberOfLines={1} style={styles.name}>
          {name}
        </ThemedText>
        <View style={[styles.yearBadge, { backgroundColor: theme.colors.surfaceAlt, borderColor: theme.colors.border }]}>
          <ThemedText variant="caption" weight="700" color={theme.colors.textMuted}>
            {harvest.year}
          </ThemedText>
        </View>
      </View>

      <MetaRow icon="resize-outline" value={`${harvest.area} ${t('hectares')}`} />
      {harvest.field ? <MetaRow icon="map-outline" value={harvest.field} /> : null}
      {harvest.plantedDate ? <MetaRow icon="calendar-outline" value={harvest.plantedDate} /> : null}
      {harvest.expectedHarvestDate ? (
        <MetaRow icon="calendar-number-outline" value={harvest.expectedHarvestDate} />
      ) : null}
      {harvest.expectedYield ? <MetaRow icon="trending-up-outline" value={formatQuantity(harvest.expectedYield, lang)} /> : null}
      {harvest.actualYield ? (
        <MetaRow icon="basket-outline" value={formatQuantity(harvest.actualYield, lang)} color={theme.colors.success} />
      ) : null}
      {harvest.notes ? <MetaRow icon="document-text-outline" value={harvest.notes} lines={2} /> : null}

      <View style={[styles.status, { backgroundColor: statusColor + '22' }]}>
        <View style={[styles.dot, { backgroundColor: statusColor }]} />
        <ThemedText variant="caption" color={statusColor} weight="700">
          {t(STATUS_KEY[harvest.status])}
        </ThemedText>
      </View>

      {pastRecords.length > 0 && (
        <View style={[styles.history, { borderTopColor: theme.colors.border }]}>
          <ThemedText variant="label" color={theme.colors.textFaint} style={styles.historyTitle}>
            {t('cropHistory')}
          </ThemedText>
          {pastRecords.map((item) => (
            <View key={item.id} style={styles.historyRow}>
              <ThemedText variant="caption" weight="700" color={theme.colors.textMuted}>
                {item.year}
              </ThemedText>
              <ThemedText variant="caption" color={theme.colors.textMuted} numberOfLines={1} style={styles.historyValue}>
                {item.actualYield || item.expectedYield
                  ? formatQuantity(item.actualYield || item.expectedYield, lang)
                  : t(STATUS_KEY[item.status])}
              </ThemedText>
            </View>
          ))}
        </View>
      )}
    </Card>
  );
}

function MetaRow({
  icon,
  value,
  color,
  lines = 1,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  value: string;
  color?: string;
  lines?: number;
}) {
  const { theme } = useTheme();
  return (
    <View style={styles.metaRow}>
      <Ionicons name={icon} size={13} color={color ?? theme.colors.textMuted} />
      <ThemedText
        variant="caption"
        color={color ?? theme.colors.textMuted}
        numberOfLines={lines}
        style={styles.metaValue}
      >
        {value}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 14, gap: 6 },
  top: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  emojiWrap: {
    width: 46,
    height: 46,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  emoji: { fontSize: 24 },
  nameRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginTop: 4 },
  name: { flex: 1 },
  yearBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  metaRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 5 },
  metaValue: { flex: 1 },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    marginTop: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  history: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 3,
  },
  historyTitle: { textTransform: 'uppercase', marginBottom: 2 },
  historyRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  historyValue: { flex: 1 },
});
