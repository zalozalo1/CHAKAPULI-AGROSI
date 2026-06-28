import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Screen, ThemedText, DetailHeader, Input, Button, Card } from '@/components';
import { CropSelectField, DatePickerField, NotesField } from '@/components/HarvestFormFields';
import { HarvestEstimateCard } from '@/components/HarvestEstimateCard';
import { useTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';
import { useAppData } from '@/context/AppDataContext';
import { ApiError } from '@/config/api';
import { radius } from '@/theme/themes';
import { parseNumeric } from '@/utils/area';
import { estimateHarvest } from '@/utils/harvestEstimates';
import { normalizedLandAreaSquareMeters } from '@/utils/land';

function statusFromPlantedDate(value: string) {
  const planted = new Date(`${value}T00:00:00`);
  if (Number.isNaN(planted.getTime())) return 'planned' as const;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return planted > today ? 'planned' as const : 'growing' as const;
}

export default function AddHarvest() {
  const { theme } = useTheme();
  const { t, lang } = useLanguage();
  const { harvests, lands, plants, landEnvironment, addHarvest } = useAppData();
  const router = useRouter();
  const params = useLocalSearchParams<{ landId?: string }>();
  const defaultLand = useMemo(() => lands[0], [lands]);
  const initialLand = useMemo(
    () => lands.find((land) => land.id === params.landId) ?? defaultLand,
    [defaultLand, lands, params.landId],
  );

  const [cropId, setCropId] = useState<string | null>(null);
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [area, setArea] = useState('');
  const [plantedDate, setPlantedDate] = useState('');
  const [expectedHarvestDate, setExpectedHarvestDate] = useState('');
  const [landId, setLandId] = useState<string | null>(initialLand?.id ?? null);
  const [expectedYield, setExpectedYield] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const selectedPlant = plants.find((plant) => plant.id === cropId);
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
    if (!landId && initialLand) {
      setLandId(initialLand.id);
    }
  }, [initialLand, landId]);

  const chooseLand = (id: string | null) => {
    setLandId(id);
  };

  if (lands.length === 0) {
    return (
      <Screen scroll>
        <DetailHeader title={t('addHarvestTitle')} />
        <Card style={styles.noLandCard}>
          <ThemedText variant="subtitle">
            {lang === 'ka' ? 'ჯერ ნაკვეთი დაამატე' : 'Add a land first'}
          </ThemedText>
          <ThemedText variant="muted" color={theme.colors.textMuted}>
            {lang === 'ka'
              ? 'მოსავლის დამატება შესაძლებელია მხოლოდ კონკრეტულ ნაკვეთზე.'
              : 'Harvests can only be added to an existing land.'}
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

  const save = async () => {
    const crop = plants.find((p) => p.id === cropId);
    if (!crop) {
      Alert.alert(t('addHarvestTitle'), t('pickCropFirst'));
      return;
    }
    const parsedYear = Number(year.trim());
    if (!Number.isInteger(parsedYear) || parsedYear < 2000 || parsedYear > 2100) {
      Alert.alert(t('addHarvestTitle'), t('invalidYear'));
      return;
    }
    const land = lands.find((item) => item.id === landId);
    if (!land) {
      Alert.alert(t('addHarvestTitle'), t('pickLandFirst'));
      return;
    }
    const duplicateHarvest = harvests.some(
      (item) => item.cropId === crop.id && item.landId === land.id && item.year === parsedYear,
    );
    if (duplicateHarvest) {
      Alert.alert(t('addHarvestTitle'), t('duplicateHarvest'));
      return;
    }
    const areaSquareMeters = parseNumeric(area);
    if (!areaSquareMeters || areaSquareMeters <= 0) {
      Alert.alert(t('addHarvestTitle'), t('invalidPlantedArea'));
      return;
    }
    const landSquareMeters = normalizedLandAreaSquareMeters(land);
    const plantedOnLand = harvests
      .filter((item) => item.landId === land.id)
      .reduce((sum, item) => sum + (parseNumeric(item.area) ?? 0), 0);
    if (landSquareMeters && plantedOnLand + areaSquareMeters > landSquareMeters) {
      Alert.alert(t('addHarvestTitle'), t('plantedAreaExceedsLand'));
      return;
    }
    if (!plantedDate.trim()) {
      Alert.alert(t('addHarvestTitle'), t('pickPlantingDate'));
      return;
    }
    setSaving(true);
    try {
      await addHarvest({
        cropId: crop.id,
        year: parsedYear,
        cropName: crop.name,
        cropNameKa: crop.nameKa,
        emoji: crop.emoji,
        color: crop.color,
        area: area.trim() || '-',
        unit: t('hectares'),
        landId: land?.id,
        field: land?.name,
        plantedDate: plantedDate.trim() || undefined,
        expectedHarvestDate: expectedHarvestDate.trim() || undefined,
        expectedYield: expectedYield.trim() || undefined,
        status: statusFromPlantedDate(plantedDate),
        notes: notes.trim() || undefined,
      });
      Alert.alert(t('addHarvestTitle'), t('harvestAdded'), [
        { text: t('ok'), onPress: () => router.back() },
      ]);
    } catch (error) {
      const message =
        error instanceof ApiError && error.status === 409
          ? t('duplicateHarvest')
          : error instanceof Error
            ? error.message
            : 'Could not save harvest.';
      Alert.alert(
        t('addHarvestTitle'),
        message,
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen scroll keyboardAware>
      <DetailHeader title={t('addHarvestTitle')} />

      <CropSelectField
        label={t('cropField')}
        plants={plants}
        selectedId={cropId}
        onSelect={setCropId}
        placeholder={t('chooseCrop')}
      />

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

      {lands.length > 1 ? (
        <>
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
        </>
      ) : null}

      <NotesField
        label={t('notesField')}
        value={notes}
        onChangeText={setNotes}
        placeholder={t('notesPlaceholder')}
      />

      <Button
        label={t('saveHarvest')}
        icon="checkmark"
        loading={saving}
        onPress={() => void save()}
        style={styles.saveBtn}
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
  sectionLabel: { marginTop: 10, marginBottom: 12, marginLeft: 4, textTransform: 'uppercase' },
  fieldLabel: { marginBottom: 10, marginLeft: 4, textTransform: 'uppercase' },
  chipScroll: { marginBottom: 18 },
  chipRow: { gap: 8, paddingRight: 8 },
  selectChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  saveBtn: { marginTop: 16 },
});
