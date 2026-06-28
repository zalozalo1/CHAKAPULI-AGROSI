import { Theme, ThemeColors } from '@/types';

const darkColors: ThemeColors = {
  background: '#0A100A',
  surface: '#111A11',
  surfaceAlt: '#16221F',
  card: '#132013',
  primary: '#3DDC84',
  primaryDark: '#26A65B',
  primarySoft: 'rgba(61, 220, 132, 0.14)',
  onPrimary: '#06210F',
  text: '#F2F7F2',
  textMuted: '#A6B5A6',
  textFaint: '#6E7E6E',
  border: '#1F2D1F',
  inputBackground: '#162216',
  danger: '#FF6B6B',
  warning: '#FFC65C',
  success: '#3DDC84',
  tabBar: '#0C140C',
  overlay: 'rgba(0, 0, 0, 0.6)',
  shadow: '#000000',
};

const lightColors: ThemeColors = {
  background: '#F4FAF4',
  surface: '#FFFFFF',
  surfaceAlt: '#EEF6EE',
  card: '#FFFFFF',
  primary: '#1F9D55',
  primaryDark: '#157C42',
  primarySoft: 'rgba(31, 157, 85, 0.12)',
  onPrimary: '#FFFFFF',
  text: '#0E1A0E',
  textMuted: '#546654',
  textFaint: '#8A9A8A',
  border: '#DCE8DC',
  inputBackground: '#F1F7F1',
  danger: '#E03B3B',
  warning: '#E0922A',
  success: '#1F9D55',
  tabBar: '#FFFFFF',
  overlay: 'rgba(0, 0, 0, 0.4)',
  shadow: '#1A2E1A',
};

export const darkTheme: Theme = { mode: 'dark', colors: darkColors };
export const lightTheme: Theme = { mode: 'light', colors: lightColors };

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
};

export const radius = {
  sm: 8,
  md: 14,
  lg: 20,
  xl: 28,
  pill: 999,
};
