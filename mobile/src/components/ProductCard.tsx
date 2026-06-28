import React from 'react';
import { Image, Linking, Pressable, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ThemedText } from './Themed';
import { useTheme } from '@/context/ThemeContext';
import { radius } from '@/theme/themes';
import type { ProductCard as ProductCardType } from '@/types';

export function ProductCard({ product, style }: { product: ProductCardType; style?: StyleProp<ViewStyle> }) {
  const { theme } = useTheme();

  const openUrl = () => {
    if (product.url) Linking.openURL(product.url).catch(() => {});
  };

  return (
    <Pressable
      onPress={openUrl}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: theme.colors.surfaceAlt,
          borderColor: theme.colors.border,
          opacity: pressed ? 0.85 : 1,
        },
        style,
      ]}
    >
      <View style={styles.row}>
        {product.image_url ? (
          <Image source={{ uri: product.image_url }} style={styles.image} />
        ) : (
          <View style={[styles.image, styles.imagePlaceholder, { backgroundColor: theme.colors.inputBackground }]}>
            <Ionicons name="leaf-outline" size={18} color={theme.colors.textFaint} />
          </View>
        )}
        <View style={styles.info}>
          <View style={styles.nameRow}>
            <ThemedText variant="body" weight="700" style={styles.name} numberOfLines={2}>
              {product.name}
            </ThemedText>
            {product.price_gel != null && (
              <ThemedText variant="label" color={theme.colors.primary} weight="700">
                {product.price_gel.toFixed(0)} ₾
              </ThemedText>
            )}
          </View>
          {product.active_ingredient ? (
            <ThemedText variant="caption" color={theme.colors.textMuted} numberOfLines={1}>
              {product.active_ingredient}
            </ThemedText>
          ) : null}
          {product.summary ? (
            <ThemedText variant="caption" color={theme.colors.textMuted} style={styles.summary} numberOfLines={2}>
              {product.summary}
            </ThemedText>
          ) : null}
          <View style={styles.linkRow}>
            <Ionicons name="open-outline" size={12} color={theme.colors.primary} />
            <ThemedText variant="caption" color={theme.colors.primary}>
              View product
            </ThemedText>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.md,
    borderWidth: 1,
    padding: 10,
    gap: 6,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
  },
  image: {
    width: 56,
    height: 56,
    borderRadius: radius.sm,
    resizeMode: 'contain',
  },
  imagePlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: {
    flex: 1,
    gap: 2,
  },
  nameRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  name: {
    flexShrink: 1,
  },
  summary: {
    marginTop: 2,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
});
