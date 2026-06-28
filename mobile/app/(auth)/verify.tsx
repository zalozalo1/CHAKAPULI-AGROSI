import React, { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Screen, ThemedText, Button, DetailHeader, useKeyboardAwareScroll } from '@/components';
import { useTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';
import { useAuth } from '@/context/AuthContext';
import { radius } from '@/theme/themes';

const CODE_LENGTH = 6;

export default function Verify() {
  const { theme } = useTheme();
  const { t } = useLanguage();
  const { verifyRegistration, resendVerification, requestPasswordReset } = useAuth();
  const router = useRouter();
  const params = useLocalSearchParams<{
    mode?: string;
    email?: string;
    target?: string;
  }>();

  const [digits, setDigits] = useState<string[]>(Array(CODE_LENGTH).fill(''));
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [seconds, setSeconds] = useState(30);
  const inputs = useRef<(TextInput | null)[]>([]);

  useEffect(() => {
    inputs.current[0]?.focus();
  }, []);

  useEffect(() => {
    if (seconds <= 0) return;
    const id = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [seconds]);

  const handleChange = (text: string, index: number) => {
    const value = text.replace(/[^0-9]/g, '');

    if (value.length > 1) {
      const next = [...digits];
      const startIndex = value.length >= CODE_LENGTH ? 0 : index;
      const pastedDigits = value.slice(0, CODE_LENGTH - startIndex).split('');

      pastedDigits.forEach((digit, offset) => {
        next[startIndex + offset] = digit;
      });

      setDigits(next);

      const firstEmptyIndex = next.findIndex((digit) => !digit);
      if (firstEmptyIndex >= 0) {
        inputs.current[firstEmptyIndex]?.focus();
      } else {
        inputs.current[CODE_LENGTH - 1]?.blur();
      }
      return;
    }

    const digit = value.slice(-1);
    const next = [...digits];
    next[index] = digit;
    setDigits(next);
    if (digit && index < CODE_LENGTH - 1) {
      inputs.current[index + 1]?.focus();
    }
  };

  const handleKeyPress = (key: string, index: number) => {
    if (key === 'Backspace' && !digits[index] && index > 0) {
      inputs.current[index - 1]?.focus();
    }
  };

  const code = digits.join('');
  const complete = code.length === CODE_LENGTH;

  const handleVerify = async () => {
    if (!complete) return;
    setLoading(true);

    try {
      if (params.mode === 'reset') {
        router.push({
          pathname: '/(auth)/reset-password',
          params: { email: params.email ?? params.target, code },
        });
        return;
      }

      await verifyRegistration(params.email ?? '', code);
    } catch (error) {
      Alert.alert(t('verify'), error instanceof Error ? error.message : 'Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    const email = params.email ?? params.target;
    if (!email) return;
    setResending(true);
    try {
      if (params.mode === 'reset') {
        await requestPasswordReset(email);
      } else {
        await resendVerification(email);
      }
      setSeconds(30);
      setDigits(Array(CODE_LENGTH).fill(''));
      inputs.current[0]?.focus();
    } catch (error) {
      Alert.alert(t('verify'), error instanceof Error ? error.message : 'Could not resend code.');
    } finally {
      setResending(false);
    }
  };

  return (
    <Screen scroll keyboardAware>
      <DetailHeader />
      <ThemedText style={styles.icon}>📩</ThemedText>
      <ThemedText variant="title" style={styles.title}>
        {t('verifyTitle')}
      </ThemedText>
      <ThemedText variant="body" color={theme.colors.textMuted} style={styles.subtitle}>
        {t('verifySubtitle')} {params.target ?? t('yourInbox')}
      </ThemedText>

      <View style={styles.codeRow}>
        {digits.map((digit, index) => (
          <CodeInput
            key={index}
            ref={(el) => {
              inputs.current[index] = el;
            }}
            value={digit}
            onChangeText={(text) => handleChange(text, index)}
            onKeyPress={({ nativeEvent }) => handleKeyPress(nativeEvent.key, index)}
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            style={[
              styles.codeBox,
              {
                color: theme.colors.text,
                backgroundColor: theme.colors.inputBackground,
                borderColor: digit ? theme.colors.primary : theme.colors.border,
              },
            ]}
          />
        ))}
      </View>

      <Button
        label={t('verify')}
        loading={loading}
        disabled={!complete}
        onPress={handleVerify}
        style={styles.verifyBtn}
      />

      <View style={styles.resendRow}>
        {seconds > 0 ? (
          <ThemedText variant="muted" color={theme.colors.textMuted}>
            {t('resendCode')} ({seconds}s)
          </ThemedText>
        ) : (
          <Pressable onPress={handleResend} disabled={resending} hitSlop={6}>
            <ThemedText variant="label" color={theme.colors.primary}>
              {t('resendCode')}
            </ThemedText>
          </Pressable>
        )}
      </View>
    </Screen>
  );
}

const CodeInput = React.forwardRef<TextInput, React.ComponentProps<typeof TextInput>>(
  function CodeInput(props, ref) {
    const protectFocusedField = useKeyboardAwareScroll();

    return (
      <TextInput
        {...props}
        ref={ref}
        onFocus={(event) => {
          protectFocusedField?.();
          props.onFocus?.(event);
        }}
      />
    );
  },
);

const styles = StyleSheet.create({
  icon: { fontSize: 48, marginTop: 12, marginBottom: 12 },
  title: { marginBottom: 8 },
  subtitle: { marginBottom: 32 },
  codeRow: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 32 },
  codeBox: {
    width: 46,
    height: 60,
    borderRadius: radius.md,
    borderWidth: 1.5,
    textAlign: 'center',
    fontSize: 24,
    fontWeight: '700',
  },
  verifyBtn: { marginBottom: 20 },
  resendRow: { alignItems: 'center' },
});
