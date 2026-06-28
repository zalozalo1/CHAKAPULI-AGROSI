import React, { useState } from 'react';
import { Alert, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen, ThemedText, Button, Input, DetailHeader } from '@/components';
import { useTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';
import { useAuth } from '@/context/AuthContext';

export default function ForgotPassword() {
  const { theme } = useTheme();
  const { t } = useLanguage();
  const { requestPasswordReset } = useAuth();
  const router = useRouter();

  const [email, setEmail] = useState('');
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);

  const handleSend = async () => {
    const target = email.trim();
    if (!target.includes('@')) {
      setError('Enter a valid email');
      return;
    }
    setError(undefined);
    setLoading(true);
    try {
      await requestPasswordReset(target);
      router.push({
        pathname: '/(auth)/verify',
        params: { mode: 'reset', email: target, target },
      });
    } catch (requestError) {
      Alert.alert(
        t('forgotTitle'),
        requestError instanceof Error ? requestError.message : 'Could not send reset code.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen scroll keyboardAware>
      <DetailHeader />
        <ThemedText style={styles.icon}>🔑</ThemedText>
        <ThemedText variant="title" style={styles.title}>
          {t('forgotTitle')}
        </ThemedText>
        <ThemedText variant="body" color={theme.colors.textMuted} style={styles.subtitle}>
          {t('forgotSubtitle')}
        </ThemedText>

        <Input
          label={t('email')}
          value={email}
          onChangeText={setEmail}
          placeholder="farmer@example.com"
          icon="at-outline"
          keyboardType="email-address"
          autoCapitalize="none"
          error={error}
        />

        <Button
          label={t('sendCode')}
          icon="paper-plane-outline"
          loading={loading}
          onPress={() => void handleSend()}
        />
    </Screen>
  );
}

const styles = StyleSheet.create({
  icon: { fontSize: 48, marginTop: 12, marginBottom: 12 },
  title: { marginBottom: 8 },
  subtitle: { marginBottom: 28 },
});
