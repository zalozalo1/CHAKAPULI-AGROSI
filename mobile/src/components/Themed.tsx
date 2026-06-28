import React from 'react';
import { Text, TextProps, StyleSheet } from 'react-native';
import { useTheme } from '@/context/ThemeContext';

type Variant = 'title' | 'heading' | 'subtitle' | 'body' | 'muted' | 'label' | 'caption';

interface ThemedTextProps extends TextProps {
  variant?: Variant;
  color?: string;
  center?: boolean;
  weight?: '400' | '500' | '600' | '700' | '800';
}

export function ThemedText({
  variant = 'body',
  color,
  center,
  weight,
  style,
  ...rest
}: ThemedTextProps) {
  const { theme } = useTheme();

  const variantStyle = styles[variant];
  const customStyle = StyleSheet.flatten(style);
  const customFontSize =
    typeof customStyle?.fontSize === 'number' ? customStyle.fontSize : undefined;
  const hasCustomLineHeight = typeof customStyle?.lineHeight === 'number';
  const customLineHeight =
    customFontSize && !hasCustomLineHeight
      ? { lineHeight: Math.ceil(customFontSize * 1.2) }
      : null;
  const defaultColor =
    variant === 'muted' || variant === 'caption'
      ? theme.colors.textMuted
      : theme.colors.text;

  return (
    <Text
      {...rest}
      style={[
        variantStyle,
        { color: color ?? defaultColor },
        weight ? { fontWeight: weight } : null,
        center ? { textAlign: 'center' } : null,
        customLineHeight,
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 30, fontWeight: '800', letterSpacing: -0.5 },
  heading: { fontSize: 22, fontWeight: '700', letterSpacing: -0.3 },
  subtitle: { fontSize: 17, fontWeight: '600' },
  body: { fontSize: 15, fontWeight: '400', lineHeight: 22 },
  muted: { fontSize: 14, fontWeight: '400', lineHeight: 20 },
  label: { fontSize: 13, fontWeight: '600', letterSpacing: 0.2 },
  caption: { fontSize: 12, fontWeight: '500' },
});
