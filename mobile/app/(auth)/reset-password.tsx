import React, { useState } from 'react';
import { Alert, StyleSheet } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, DetailHeader, Input, Screen, ThemedText } from '@/components';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { useTheme } from '@/context/ThemeContext';

export default function ResetPassword() {
  const { theme } = useTheme();
  const { t } = useLanguage();
  const { resetPassword } = useAuth();
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string; code?: string }>();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<{ password?: string; confirmPassword?: string }>({});

  const handleReset = async () => {
    const next: typeof errors = {};
    if (password.length < 8) next.password = 'Min 8 characters';
    if (password !== confirmPassword) next.confirmPassword = 'Passwords do not match';
    setErrors(next);
    if (Object.keys(next).length) return;

    if (!params.email || !params.code) {
      Alert.alert(t('forgotTitle'), 'Reset code is missing. Request a new code.');
      router.replace('/(auth)/forgot-password');
      return;
    }

    setLoading(true);
    try {
      await resetPassword(params.email, params.code, password);
      Alert.alert(t('forgotTitle'), 'Password has been reset. You can now sign in.', [
        { text: t('ok'), onPress: () => router.replace('/(auth)/sign-in') },
      ]);
    } catch (error) {
      Alert.alert(t('forgotTitle'), error instanceof Error ? error.message : 'Could not reset password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen scroll keyboardAware>
      <DetailHeader />
        <ThemedText variant="title" style={styles.title}>
          {t('forgotTitle')}
        </ThemedText>
        <ThemedText variant="body" color={theme.colors.textMuted} style={styles.subtitle}>
          {params.email
            ? `${t('resetPasswordSubtitle')} ${params.email}.`
            : t('resetPasswordSubtitleNoEmail')}
        </ThemedText>

        <Input
          label={t('password')}
          value={password}
          onChangeText={setPassword}
          placeholder="********"
          secureTextEntry
          icon="lock-closed-outline"
          error={errors.password}
        />
        <Input
          label={t('confirmPassword')}
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          placeholder="********"
          secureTextEntry
          icon="lock-closed-outline"
          error={errors.confirmPassword}
        />

        <Button
          label={t('saveChanges')}
          icon="checkmark"
          loading={loading}
          onPress={() => void handleReset()}
        />
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { marginTop: 8, marginBottom: 8 },
  subtitle: { marginBottom: 28 },
});
