import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen, ThemedText, Button, Input, DetailHeader } from '@/components';
import { useTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';
import { useAuth } from '@/context/AuthContext';

export default function SignIn() {
  const { theme } = useTheme();
  const { t } = useLanguage();
  const { signIn } = useAuth();
  const router = useRouter();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});

  const handleSignIn = async () => {
    const next: typeof errors = {};
    if (!email.includes('@')) next.email = 'Enter a valid email';
    if (password.length < 4) next.password = 'Min 4 characters';
    setErrors(next);
    if (Object.keys(next).length) return;

    setLoading(true);
    try {
      await signIn(email, password);
      // Navigation handled by AuthGate.
    } catch (error) {
      Alert.alert(t('signIn'), error instanceof Error ? error.message : 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen scroll keyboardAware>
      <DetailHeader />
        <ThemedText variant="title" style={styles.title}>
          {t('signIn')}
        </ThemedText>
        <ThemedText variant="body" color={theme.colors.textMuted} style={styles.subtitle}>
          {t('signInSubtitle')}
        </ThemedText>

        <Input
          label={t('email')}
          value={email}
          onChangeText={setEmail}
          placeholder="farmer@example.com"
          keyboardType="email-address"
          icon="mail-outline"
          error={errors.email}
        />
        <Input
          label={t('password')}
          value={password}
          onChangeText={setPassword}
          placeholder="••••••••"
          secureTextEntry
          icon="lock-closed-outline"
          error={errors.password}
        />

        <Pressable
          onPress={() => router.push('/(auth)/forgot-password')}
          hitSlop={6}
          style={styles.forgot}
        >
          <ThemedText variant="label" color={theme.colors.primary}>
            {t('forgotPassword')}
          </ThemedText>
        </Pressable>

        <Button label={t('signIn')} loading={loading} onPress={handleSignIn} />

        <View style={styles.footer}>
          <ThemedText variant="muted" color={theme.colors.textMuted}>
            {t('noAccount')}{' '}
          </ThemedText>
          <Pressable onPress={() => router.replace('/(auth)/register')} hitSlop={6}>
            <ThemedText variant="label" color={theme.colors.primary}>
              {t('signUp')}
            </ThemedText>
          </Pressable>
        </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { marginTop: 8, marginBottom: 8 },
  subtitle: { marginBottom: 28 },
  forgot: { alignSelf: 'flex-end', marginBottom: 24 },
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: 24 },
});
