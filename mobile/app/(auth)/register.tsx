import React, { useState } from "react";
import {
  Alert,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { Screen, ThemedText, Button, Input, DetailHeader } from "@/components";
import { useTheme } from "@/context/ThemeContext";
import { useLanguage } from "@/context/LanguageContext";
import { useAuth } from "@/context/AuthContext";

export default function Register() {
  const { theme } = useTheme();
  const { t } = useLanguage();
  const { register } = useAuth();
  const router = useRouter();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const handleRegister = async () => {
    const next: Record<string, string> = {};
    if (name.trim().length < 2) next.name = "Enter your name";
    if (!email.includes("@")) next.email = "Enter a valid email";
    if (password.length < 8) next.password = "Min 8 characters";
    if (confirm !== password) next.confirm = "Passwords do not match";
    setErrors(next);
    if (Object.keys(next).length) return;

    setLoading(true);
    try {
      await register(name.trim(), email.trim(), password);
      router.push({
        pathname: "/(auth)/verify",
        params: { mode: "register", email: email.trim(), target: email.trim() },
      });
    } catch (error) {
      Alert.alert(
        t("register"),
        error instanceof Error ? error.message : "Registration failed.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen scroll keyboardAware>
      <DetailHeader />
        <ThemedText variant="title" style={styles.title}>
          {t("register")}
        </ThemedText>
        <ThemedText
          variant="body"
          color={theme.colors.textMuted}
          style={styles.subtitle}
        >
          {t("registerSubtitle")}
        </ThemedText>

        <Input
          label={t("fullName")}
          value={name}
          onChangeText={setName}
          placeholder={t("fullNamePlaceholder")}
          autoCapitalize="words"
          icon="person-outline"
          error={errors.name}
        />
        <Input
          label={t("email")}
          value={email}
          onChangeText={setEmail}
          placeholder="farmer@example.com"
          keyboardType="email-address"
          icon="mail-outline"
          autoCapitalize="none"
          error={errors.email}
        />
        <Input
          label={t("password")}
          value={password}
          onChangeText={setPassword}
          placeholder="••••••••"
          secureTextEntry
          icon="lock-closed-outline"
          error={errors.password}
        />
        <Input
          label={t("confirmPassword")}
          value={confirm}
          onChangeText={setConfirm}
          placeholder="••••••••"
          secureTextEntry
          icon="lock-closed-outline"
          error={errors.confirm}
        />

        <Button
          label={t("continue")}
          icon="arrow-forward"
          loading={loading}
          onPress={handleRegister}
        />

        <View style={styles.footer}>
          <ThemedText variant="muted" color={theme.colors.textMuted}>
            {t("haveAccount")}{" "}
          </ThemedText>
          <Pressable
            onPress={() => router.replace("/(auth)/sign-in")}
            hitSlop={6}
          >
            <ThemedText variant="label" color={theme.colors.primary}>
              {t("signIn")}
            </ThemedText>
          </Pressable>
        </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { marginTop: 8, marginBottom: 8 },
  subtitle: { marginBottom: 24 },
  footer: { flexDirection: "row", justifyContent: "center", marginTop: 24 },
});
