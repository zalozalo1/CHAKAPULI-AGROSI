import React from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  Screen,
  ThemedText,
  DetailHeader,
  Card,
  Button,
  SettingRow,
} from '@/components';
import { useTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';
import { useAuth } from '@/context/AuthContext';
import { useAppData } from '@/context/AppDataContext';
import { AccountSettings } from '@/types';

export default function Settings() {
  const { theme, isDark, setMode } = useTheme();
  const { t, lang, setLang } = useLanguage();
  const { user, signOut, updateSettings } = useAuth();
  const { savedNews, favoritePlants, notifications, setNotification } = useAppData();
  const router = useRouter();
  const accountLocation = user?.currentLocation || user?.region;

  const saveSettings = (patch: Partial<AccountSettings>, applyLocal: () => void) => {
    updateSettings(patch)
      .then(applyLocal)
      .catch((error) => {
        Alert.alert(
          t('settings'),
          error instanceof Error ? error.message : 'Could not update settings.',
        );
      });
  };

  const handleLogout = () => {
    Alert.alert(t('logout'), t('logoutConfirm'), [
      { text: t('cancel'), style: 'cancel' },
      { text: t('logout'), style: 'destructive', onPress: signOut },
    ]);
  };

  return (
    <Screen scroll>
      <DetailHeader title={t('settings')} />

      <ThemedText variant="label" color={theme.colors.textMuted} style={styles.sectionLabel}>
        {t('account')}
      </ThemedText>
      <Card padded={false} style={styles.section}>
        <View style={styles.sectionInner}>
          <SettingRow
            icon="bookmark-outline"
            label={t('savedNews')}
            badge={savedNews.length}
            onPress={() => router.push('/saved-news')}
          />
          <Divider />
          <SettingRow
            icon="leaf-outline"
            label={t('favoritePlants')}
            badge={favoritePlants.length}
            onPress={() => router.push('/favorite-plants')}
          />
          {accountLocation ? (
            <>
              <Divider />
              <SettingRow
                icon="location-outline"
                label={t('currentLocationLabel')}
                value={accountLocation}
                iconColor={theme.colors.warning}
              />
            </>
          ) : null}
        </View>
      </Card>

      <ThemedText variant="label" color={theme.colors.textMuted} style={styles.sectionLabel}>
        {t('notifications')}
      </ThemedText>
      <Card padded={false} style={styles.section}>
        <View style={styles.sectionInner}>
          <SettingRow
            icon="notifications-outline"
            label={t('pushNotifications')}
            toggle
            toggleValue={notifications.push}
            onToggle={(value) =>
              saveSettings({ pushNotifications: value }, () => setNotification('push', value))
            }
          />
          <Divider />
          <SettingRow
            icon="rainy-outline"
            label={t('weatherAlerts')}
            toggle
            toggleValue={notifications.weather}
            onToggle={(value) =>
              saveSettings({ weatherAlerts: value }, () => setNotification('weather', value))
            }
          />
          <Divider />
          <SettingRow
            icon="newspaper-outline"
            label={t('newsUpdates')}
            toggle
            toggleValue={notifications.news}
            onToggle={(value) =>
              saveSettings({ newsUpdates: value }, () => setNotification('news', value))
            }
          />
        </View>
      </Card>

      <ThemedText variant="label" color={theme.colors.textMuted} style={styles.sectionLabel}>
        {t('preferences')}
      </ThemedText>
      <Card padded={false} style={styles.section}>
        <View style={styles.sectionInner}>
          <SettingRow
            icon="language-outline"
            label={t('language')}
            value={lang === 'en' ? t('english') : t('georgian')}
            onPress={() => {
              const nextLanguage = lang === 'en' ? 'ka' : 'en';
              saveSettings({ language: nextLanguage }, () => setLang(nextLanguage));
            }}
          />
          <Divider />
          <SettingRow
            icon={isDark ? 'moon-outline' : 'sunny-outline'}
            label={t('theme')}
            toggle
            toggleValue={isDark}
            onToggle={(enabled) => {
              const nextMode = enabled ? 'dark' : 'light';
              saveSettings({ themeMode: nextMode }, () => setMode(nextMode));
            }}
          />
          <Divider />
          <SettingRow
            icon="help-circle-outline"
            label={t('help')}
            onPress={() => router.push('/help')}
          />
        </View>
      </Card>

      <Button
        label={t('logout')}
        variant="outline"
        icon="log-out-outline"
        onPress={handleLogout}
        style={styles.logout}
      />

      <ThemedText variant="caption" color={theme.colors.textFaint} center style={styles.version}>
        {t('appName')} · v1.0.0
      </ThemedText>
    </Screen>
  );
}

function Divider() {
  const { theme } = useTheme();
  return (
    <View
      style={{ height: StyleSheet.hairlineWidth, backgroundColor: theme.colors.border, marginLeft: 52 }}
    />
  );
}

const styles = StyleSheet.create({
  sectionLabel: { marginTop: 22, marginBottom: 10, marginLeft: 4, textTransform: 'uppercase' },
  section: { marginBottom: 4 },
  sectionInner: { paddingHorizontal: 14, paddingVertical: 2 },
  logout: { marginTop: 28 },
  version: { marginTop: 20 },
});
