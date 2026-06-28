import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { Screen, ThemedText, Button } from '@/components';
import { useTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';
export default function Welcome() {
  const { theme, isDark } = useTheme();
  const { t } = useLanguage();
  const router = useRouter();

  const gradient: [string, string] = isDark
    ? ['#0E2417', '#0A100A']
    : ['#E4F5EA', '#F4FAF4'];

  return (
    <Screen padded={false}>
      <LinearGradient colors={gradient} style={styles.hero}>
        <Image
          source={require('../../assets/logo-transparent.png')}
          style={styles.logo}
          resizeMode="contain"
        />
        <ThemedText variant="subtitle" weight="700" color={theme.colors.primary}>
          {t('appName')}
        </ThemedText>
      </LinearGradient>

      <View style={styles.content}>
        <ThemedText variant="title" style={styles.title}>
          {t('welcomeTitle')}
        </ThemedText>
        <ThemedText variant="body" color={theme.colors.textMuted} style={styles.subtitle}>
          {t('welcomeSubtitle')}
        </ThemedText>

        <View style={styles.actions}>
          <Button label={t('getStarted')} icon="arrow-forward" onPress={() => router.push('/(auth)/register')} />
          <Button label={t('signIn')} variant="outline" onPress={() => router.push('/(auth)/sign-in')} />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 24,
  },
  logo: { width: 150, height: 150 },
  content: {
    paddingHorizontal: 24,
    paddingBottom: 24,
    paddingTop: 28,
  },
  title: { marginBottom: 12 },
  subtitle: { marginBottom: 28 },
  actions: { gap: 12 },
});
