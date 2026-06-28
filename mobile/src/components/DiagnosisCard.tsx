import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ThemedText } from './Themed';
import { ProductCard } from './ProductCard';
import { useTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';
import { DiagnosisReport, ProductCard as ProductCardType } from '@/types';
import { radius } from '@/theme/themes';

function isHealthy(status: string) {
  return !/(UNHEALTHY|STRESSED)/i.test(status);
}

function TreatmentGroup({ title, items, color }: { title: string; items: string[]; color: string }) {
  if (!items?.length) return null;
  return (
    <View style={styles.group}>
      <ThemedText variant="label" color={color}>
        {title}
      </ThemedText>
      {items.map((item, i) => (
        <View key={i} style={styles.bulletRow}>
          <ThemedText variant="caption" color={color} style={styles.bulletDot}>
            •
          </ThemedText>
          <ThemedText variant="muted" style={styles.bulletText}>
            {item}
          </ThemedText>
        </View>
      ))}
    </View>
  );
}

export function DiagnosisCard({ report, products }: { report: DiagnosisReport; products?: ProductCardType[] }) {
  const { theme } = useTheme();
  const { t } = useLanguage();
  const healthy = isHealthy(report.overall_status);
  const statusColor = healthy ? theme.colors.success : theme.colors.warning;
  const hasProducts = !!products && products.length > 0;

  return (
    <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
      <View style={styles.header}>
        <Ionicons name="leaf" size={18} color={theme.colors.primary} />
        <ThemedText variant="subtitle" style={styles.headerText}>
          {report.plant_name || t('diagnosisTitle')}
        </ThemedText>
      </View>

      <View style={[styles.statusPill, { backgroundColor: statusColor + '22' }]}>
        <View style={[styles.dot, { backgroundColor: statusColor }]} />
        <ThemedText variant="caption" color={statusColor}>
          {healthy ? t('healthyStatus') : t('unhealthyStatus')}
          {typeof report.health_confidence === 'number'
            ? ` · ${Math.round(report.health_confidence * 100)}%`
            : ''}
        </ThemedText>
      </View>

      {(report.top_conditions ?? []).map((condition, idx) => (
        <View
          key={idx}
          style={[styles.condition, { borderTopColor: theme.colors.border }]}
        >
          <View style={styles.conditionHead}>
            <ThemedText variant="body" weight="700" style={styles.conditionName}>
              {condition.condition_name}
            </ThemedText>
            {typeof condition.probability_match === 'number' && (
              <ThemedText variant="caption" color={theme.colors.textMuted}>
                {Math.round(condition.probability_match * 100)}%
              </ThemedText>
            )}
          </View>
          {!!condition.description && (
            <ThemedText variant="muted" color={theme.colors.textMuted} style={styles.description}>
              {condition.description}
            </ThemedText>
          )}
          <TreatmentGroup
            title={t('prevention')}
            items={condition.intervention_protocol?.prevention ?? []}
            color={theme.colors.primary}
          />
          <TreatmentGroup
            title={t('biological')}
            items={condition.intervention_protocol?.biological ?? []}
            color={theme.colors.success}
          />
          <TreatmentGroup
            title={t('chemical')}
            items={condition.intervention_protocol?.chemical ?? []}
            color={theme.colors.warning}
          />
        </View>
      ))}

      {hasProducts && (
        <View style={[styles.productsSection, { borderTopColor: theme.colors.border }]}>
          <View style={styles.productsHeader}>
            <Ionicons name="cart-outline" size={16} color={theme.colors.primary} />
            <ThemedText variant="label" color={theme.colors.primary}>
              {t('recommendedProducts')}
            </ThemedText>
          </View>
          {products!.map((product, idx) => (
            <ProductCard key={idx} product={product} />
          ))}
          <ThemedText variant="caption" color={theme.colors.textFaint} style={styles.safetyNote}>
            შესაძლო შესატყვისი / შესაძლოა დაგვეხმაროს. დაიცავით პროდუქტის ეტიკეტის ინსტრუქცია.
          </ThemedText>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: 14,
    gap: 10,
    maxWidth: '92%',
    alignSelf: 'flex-start',
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerText: { flexShrink: 1 },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
  condition: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, gap: 6 },
  conditionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  conditionName: { flexShrink: 1 },
  description: { marginBottom: 2 },
  group: { gap: 3, marginTop: 4 },
  bulletRow: { flexDirection: 'row', gap: 6, paddingLeft: 2 },
  bulletDot: { lineHeight: 20 },
  bulletText: { flex: 1 },
  productsSection: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, gap: 8 },
  productsHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 },
  safetyNote: { marginTop: 4, lineHeight: 18 },
});
