import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ProductCard } from './ProductCard';
import { ThemedText } from './Themed';
import { useTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';
import type { ProductCard as ProductCardType } from '@/types';

export function ProductCarousel({ products }: { products?: ProductCardType[] }) {
  const { theme } = useTheme();
  const { t } = useLanguage();
  if (!products?.length) return null;

  return (
    <View style={styles.wrap}>
      <View style={styles.header}>
        <Ionicons name="cart-outline" size={16} color={theme.colors.primary} />
        <ThemedText variant="label" color={theme.colors.primary}>
          {t('recommendedProducts')}
        </ThemedText>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.list}
      >
        {products.map((product, idx) => (
          <ProductCard key={`${product.url}-${idx}`} product={product} style={styles.item} />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginVertical: 10,
    gap: 8,
    width: '100%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  list: {
    gap: 10,
    paddingRight: 16,
  },
  item: {
    width: 280,
  },
});
