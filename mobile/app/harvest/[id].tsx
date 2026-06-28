import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Screen, ThemedText, DetailHeader, Input, Button, Card } from '@/components';
import { DatePickerField, NotesField } from '@/components/HarvestFormFields';
import { HarvestEstimateCard } from '@/components/HarvestEstimateCard';
import { useTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';
import { useAppData } from '@/context/AppDataContext';
import { HarvestStatus } from '@/types';
import { radius } from '@/theme/themes';
import { parseNumeric } from '@/utils/area';
import { estimateHarvest } from '@/utils/harvestEstimates';
import { normalizedLandAreaSquareMeters } from '@/utils/land';

const STATUSES: { key: HarvestStatus; labelKey: 'statusPlanned' | 'statusGrowing' | 'statusHarvested'; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'planned', labelKey: 'statusPlanned', icon: 'time-outline' },
  { key: 'growing', labelKey: 'statusGrowing', icon: 'leaf-outline' },
  { key: 'harvested', labelKey: 'statusHarvested', icon: 'checkmark-done-outline' },
];

export default function EditHarvest() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { theme } = useTheme();
  const { t, lang } = useLanguage();
  const { harvests, lands, plants, landEnvironment, removeHarvest, updateHarvest } = useAppData();
  const router = useRouter();

  const harvest = harvests.find((item) => item.id === id);
  const defaultLand = useMemo(
    () => lands.find((item) => item.id === harvest?.landId) ?? lands[0],
    [harvest?.landId, lands],
  );

  const [year, setYear] = useState(harvest ? String(harvest.year) : String(new Date().getFullYear()));
  const [area, setArea] = useState(() => {
    if (harvest && harvest.area !== '-') return harvest.area;
    return '';
  });
  const [plantedDate, setPlantedDate] = useState(harvest?.plantedDate ?? '');
  const [expectedHarvestDate, setExpectedHarvestDate] = useState(harvest?.expectedHarvestDate ?? '');
  const [landId, setLandId] = useState<string | null>(harvest?.landId ?? defaultLand?.id ?? null);
  const [expectedYield, setExpectedYield] = useState(harvest?.expectedYield ?? '');
  const [actualYield, setActualYield] = useState(harvest?.actualYield ?? '');
  const [status, setStatus] = useState<HarvestStatus>(harvest?.status ?? 'planned');
  const [notes, setNotes] = useState(harvest?.notes ?? '');
  const [saving, setSaving] = useState(false);
  const selectedPlant = plants.find((plant) => plant.id === harvest?.cropId);
  const selectedLand = lands.find((item) => item.id === landId);
  const estimate = useMemo(
    () =>
      estimateHarvest({
        plant: selectedPlant,
        land: selectedLand,
        plantedDate,
        areaSquareMeters: area,
        environment: selectedLand ? landEnvironment[selectedLand.id] : undefined,
        lang,
      }),
    [area, landEnvironment, lang, plantedDate, selectedLand, selectedPlant],
  );

  useEffect(() => {
    if (!landId && defaultLand) {
      setLandId(defaultLand.id);
    }
  }, [defaultLand, landId]);

  if (!harvest) {
    return (
      <Screen scroll>
        <DetailHeader title={t('editHarvestTitle')} />
        <Card>
          <ThemedText variant="subtitle">{t('noHarvest')}</ThemedText>
        </Card>
      </Screen>
    );
  }

  if (lands.length === 0) {
    return (
      <Screen scroll>
        <DetailHeader title={t('editHarvestTitle')} />
        <Card style={styles.noLandCard}>
          <ThemedText variant="subtitle">
            {lang === 'ka' ? 'ჯერ ნაკვეთი დაამატე' : 'Add a land first'}
          </ThemedText>
          <ThemedText variant="muted" color={theme.colors.textMuted}>
            {lang === 'ka'
              ? 'მოსავალი უნდა ეკუთვნოდეს კონკრეტულ ნაკვეთს.'
              : 'A harvest must belong to an existing land.'}
          </ThemedText>
          <Button
            label={t('addLand')}
            icon="map-outline"
            onPress={() => router.replace('/land-map')}
            style={styles.noLandButton}
          />
        </Card>
      </Screen>
    );
  }

  const cropName = lang === 'ka' ? harvest.cropNameKa : harvest.cropName;

  const chooseLand = (nextLandId: string) => {
    setLandId(nextLandId);
  };

  const save = async () => {
    const parsedYear = Number(year.trim());
    if (!Number.isInteger(parsedYear) || parsedYear < 2000 || parsedYear > 2100) {
      Alert.alert(t('editHarvestTitle'), t('invalidYear'));
      return;
    }
    const land = lands.find((item) => item.id === landId);
    if (!land) {
      Alert.alert(t('editHarvestTitle'), t('pickLandFirst'));
      return;
    }
    const areaSquareMeters = parseNumeric(area);
    if (!areaSquareMeters || areaSquareMeters <= 0) {
      Alert.alert(t('editHarvestTitle'), t('invalidPlantedArea'));
      return;
    }
    const landSquareMeters = normalizedLandAreaSquareMeters(land);
    const plantedOnLand = harvests
      .filter((item) => item.landId === land.id && item.id !== harvest.id)
      .reduce((sum, item) => sum + (parseNumeric(item.area) ?? 0), 0);
    if (landSquareMeters && plantedOnLand + areaSquareMeters > landSquareMeters) {
      Alert.alert(t('editHarvestTitle'), t('plantedAreaExceedsLand'));
      return;
    }
    if (!plantedDate.trim()) {
      Alert.alert(t('editHarvestTitle'), t('pickPlantingDate'));
      return;
    }
    setSaving(true);
    try {
      await updateHarvest(harvest.id, {
        landId: land.id,
        field: land?.name,
        year: parsedYear,
        area,
        plantedDate,
        expectedHarvestDate,
        expectedYield,
        actualYield,
        status,
        notes,
      });
      Alert.alert(t('editHarvestTitle'), t('harvestUpdated'), [
        { text: t('ok'), onPress: () => router.back() },
      ]);
    } catch (error) {
      Alert.alert(
        t('editHarvestTitle'),
        error instanceof Error ? error.message : 'Could not save harvest.',
      );
    } finally {
      setSaving(false);
    }
  };

  const remove = () => {
    Alert.alert(t('editHarvestTitle'), t('removeHarvestConfirm'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('remove'),
        style: 'destructive',
        onPress: () => {
          void removeHarvest(harvest.id)
            .then(() => router.back())
            .catch((error) =>
              Alert.alert(
                t('editHarvestTitle'),
                error instanceof Error ? error.message : t('couldNotRemoveCrop'),
              ),
            );
        },
      },
    ]);
  };

  return (
    <Screen scroll keyboardAware>
      <DetailHeader title={t('editHarvestTitle')} />

      {/* Crop summary (read-only) */}
      <Card style={styles.cropCard}>
        <View style={[styles.emojiWrap, { backgroundColor: harvest.color + '22', borderColor: harvest.color + '55' }]}>
          <ThemedText style={styles.emoji}>{harvest.emoji}</ThemedText>
        </View>
        <ThemedText variant="subtitle" numberOfLines={1} style={styles.cropName}>
          {cropName}
        </ThemedText>
      </Card>

      {/* Fields */}
      <ThemedText variant="label" color={theme.colors.textMuted} style={styles.sectionLabel}>
        {t('basicInfo')}
      </ThemedText>

      <Input
        label={t('seasonYear')}
        value={year}
        onChangeText={setYear}
        placeholder={String(new Date().getFullYear())}
        icon="calendar-clear-outline"
        keyboardType="number-pad"
      />
      <Input
        label={t('areaField')}
        value={area}
        onChangeText={setArea}
        placeholder="500"
        icon="resize-outline"
        keyboardType="decimal-pad"
      />
      <DatePickerField
        label={t('plantingDate')}
        value={plantedDate}
        onChangeDate={setPlantedDate}
        placeholder={t('plantingDatePlaceholder')}
        icon="calendar-outline"
      />
      <DatePickerField
        label={t('expectedHarvestDate')}
        value={expectedHarvestDate}
        onChangeDate={setExpectedHarvestDate}
        placeholder={t('expectedHarvestDatePlaceholder')}
        icon="calendar-number-outline"
      />
      <Input
        label={t('expectedYield')}
        value={expectedYield}
        onChangeText={setExpectedYield}
        placeholder={t('expectedYieldPlaceholder')}
        icon="trending-up-outline"
      />
      <HarvestEstimateCard
        suggestedDate={estimate?.suggestedDate}
        suggestedDateLabel={estimate?.suggestedDateLabel}
        suggestedYield={estimate?.suggestedYield}
        note={estimate?.note}
        onUseDate={() => estimate?.suggestedDate && setExpectedHarvestDate(estimate.suggestedDate)}
        onUseYield={() => estimate?.suggestedYield && setExpectedYield(estimate.suggestedYield)}
      />
      <Input
        label={t('actualYield')}
        value={actualYield}
        onChangeText={setActualYield}
        placeholder={t('actualYieldPlaceholder')}
        icon="basket-outline"
      />

      {/* Land / field selector */}
      <ThemedText variant="label" color={theme.colors.textMuted} style={styles.fieldLabel}>
        {t('landField')}
      </ThemedText>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll} contentContainerStyle={styles.chipRow}>
        {lands.map((land) => (
          <SelectChip
            key={land.id}
            label={land.region || land.name}
            selected={landId === land.id}
            onPress={() => chooseLand(land.id)}
          />
        ))}
      </ScrollView>

      {/* Status selector */}
      <ThemedText variant="label" color={theme.colors.textMuted} style={styles.fieldLabel}>
        {t('statusField')}
      </ThemedText>
      <View style={styles.statusRow}>
        {STATUSES.map((s) => {
          const selected = status === s.key;
          return (
            <Pressable
              key={s.key}
              onPress={() => setStatus(s.key)}
              style={({ pressed }) => [
                styles.status,
                {
                  backgroundColor: selected ? theme.colors.primary : theme.colors.surfaceAlt,
                  borderColor: selected ? theme.colors.primary : theme.colors.border,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <Ionicons name={s.icon} size={16} color={selected ? theme.colors.onPrimary : theme.colors.textMuted} />
              <ThemedText variant="caption" weight="700" color={selected ? theme.colors.onPrimary : theme.colors.textMuted}>
                {t(s.labelKey)}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>

      <NotesField
        label={t('notesField')}
        value={notes}
        onChangeText={setNotes}
        placeholder={t('notesPlaceholder')}
      />

      <Button
        label={t('saveChanges')}
        icon="checkmark"
        loading={saving}
        onPress={() => void save()}
        style={styles.saveBtn}
      />
      <Button
        label={t('remove')}
        icon="trash-outline"
        variant="secondary"
        onPress={remove}
        style={styles.removeBtn}
      />
    </Screen>
  );
}

function SelectChip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const { theme } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.selectChip,
        {
          backgroundColor: selected ? theme.colors.primary : theme.colors.surfaceAlt,
          borderColor: selected ? theme.colors.primary : theme.colors.border,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      <ThemedText variant="label" color={selected ? theme.colors.onPrimary : theme.colors.textMuted}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  noLandCard: { gap: 12 },
  noLandButton: { marginTop: 4 },
  cropCard: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 6 },
  emojiWrap: {
    width: 46,
    height: 46,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  emoji: { fontSize: 24 },
  cropName: { flex: 1 },
  sectionLabel: { marginTop: 16, marginBottom: 12, marginLeft: 4, textTransform: 'uppercase' },
  fieldLabel: { marginBottom: 10, marginLeft: 4, textTransform: 'uppercase' },
  chipScroll: { marginBottom: 18 },
  chipRow: { gap: 8, paddingRight: 8 },
  selectChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  statusRow: { flexDirection: 'row', gap: 8, marginBottom: 18 },
  status: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  saveBtn: { marginTop: 16 },
  removeBtn: { marginTop: 10 },
});
