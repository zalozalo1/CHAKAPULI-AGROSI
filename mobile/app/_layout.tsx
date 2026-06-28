import React, { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider, useTheme } from '@/context/ThemeContext';
import { LanguageProvider, useLanguage } from '@/context/LanguageContext';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { AppDataProvider, useAppData } from '@/context/AppDataContext';

function AccountSettingsSync() {
  const { user } = useAuth();
  const { mode, setMode } = useTheme();
  const { lang, setLang } = useLanguage();
  const { notifications, setNotification } = useAppData();
  const settings = user?.settings;

  useEffect(() => {
    if (!settings || user?.isGuest) return;
    if (mode !== settings.themeMode) setMode(settings.themeMode);
    if (lang !== settings.language) setLang(settings.language);
    if (notifications.push !== settings.pushNotifications) {
      setNotification('push', settings.pushNotifications);
    }
    if (notifications.weather !== settings.weatherAlerts) {
      setNotification('weather', settings.weatherAlerts);
    }
    if (notifications.news !== settings.newsUpdates) {
      setNotification('news', settings.newsUpdates);
    }
  }, [
    lang,
    mode,
    notifications.news,
    notifications.push,
    notifications.weather,
    setLang,
    setMode,
    setNotification,
    settings,
    user?.isGuest,
  ]);

  return null;
}

function AuthGate() {
  const { isAuthenticated, isLoading } = useAuth();
  const { theme } = useTheme();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;
    const inAuthGroup = segments[0] === '(auth)';

    if (!isAuthenticated && !inAuthGroup) {
      router.replace('/(auth)/welcome');
    } else if (isAuthenticated && inAuthGroup) {
      router.replace('/(tabs)');
    }
  }, [isAuthenticated, isLoading, segments, router]);

  if (isLoading) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: theme.colors.background,
        }}
      >
        <ActivityIndicator color={theme.colors.primary} size="large" />
      </View>
    );
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: theme.colors.background },
        animation: 'slide_from_right',
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="chat" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <LanguageProvider>
          <AuthProvider>
            <AppDataProvider>
              <AccountSettingsSync />
              <AuthGate />
            </AppDataProvider>
          </AuthProvider>
        </LanguageProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
