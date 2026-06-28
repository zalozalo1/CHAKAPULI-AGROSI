import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';
import { ThemedText } from './Themed';

interface SectionHeaderProps {
  title: string;
  onSeeAll?: () => void;
}

export function SectionHeader({ title, onSeeAll }: SectionHeaderProps) {
  const { theme } = useTheme();
  const { t } = useLanguage();

  return (
    <View style={styles.row}>
      <ThemedText variant="heading">{title}</ThemedText>
      {onSeeAll && (
        <Pressable onPress={onSeeAll} hitSlop={6}>
          <ThemedText variant="label" color={theme.colors.primary}>
            {t('seeAll')}
          </ThemedText>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
});
