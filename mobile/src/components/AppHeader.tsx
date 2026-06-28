import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';
import { useAuth } from '@/context/AuthContext';
import { AccountSettings } from '@/types';
import { radius } from '@/theme/themes';
import { ThemedText } from './Themed';
import { Avatar } from './Avatar';
import { FlyingRobot } from './FlyingRobot';

interface AppHeaderProps {
  title?: string;
  subtitle?: string;
  leftContent?: React.ReactNode;
  showRobot?: boolean;
}

export function AppHeader({ title, subtitle, leftContent, showRobot }: AppHeaderProps) {
  const { theme, isDark, setMode } = useTheme();
  const { t, lang, setLang } = useLanguage();
  const { user, signOut, updateSettings } = useAuth();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);

  const close = () => setMenuOpen(false);
  const saveSettings = (patch: Partial<AccountSettings>, applyLocal: () => void) => {
    close();
    updateSettings(patch)
      .then(applyLocal)
      .catch(() => {});
  };

  const menuItems: { icon: keyof typeof Ionicons.glyphMap; label: string; action: () => void }[] = [
    {
      icon: 'person-outline',
      label: t('profile'),
      action: () => {
        close();
        router.push('/(tabs)/profile');
      },
    },
    {
      icon: isDark ? 'sunny-outline' : 'moon-outline',
      label: isDark ? t('lightMode') : t('darkMode'),
      action: () => {
        const nextMode = isDark ? 'light' : 'dark';
        saveSettings({ themeMode: nextMode }, () => setMode(nextMode));
      },
    },
    {
      icon: 'language-outline',
      label: lang === 'en' ? t('georgian') : t('english'),
      action: () => {
        const nextLanguage = lang === 'en' ? 'ka' : 'en';
        saveSettings({ language: nextLanguage }, () => setLang(nextLanguage));
      },
    },
    {
      icon: 'log-out-outline',
      label: t('logout'),
      action: () => {
        close();
        signOut();
      },
    },
  ];

  return (
    <View style={styles.header}>
      <View style={styles.titleArea}>
        {leftContent ?? (
          <>
            <ThemedText variant="heading">{title}</ThemedText>
            {subtitle && (
              <ThemedText variant="muted" color={theme.colors.textMuted}>
                {subtitle}
              </ThemedText>
            )}
          </>
        )}
      </View>

      <View style={styles.actions}>
        <Pressable
          onPress={() => router.push('/(tabs)/profile')}
          style={({ pressed }) => [{ opacity: pressed ? 0.7 : 1 }]}
          hitSlop={6}
        >
          <Avatar name={user?.name ?? 'G'} uri={user?.avatar} size={38} />
        </Pressable>

        <Pressable
          onPress={() => setMenuOpen(true)}
          hitSlop={8}
          style={({ pressed }) => [
            styles.iconBtn,
            {
              backgroundColor: theme.colors.surfaceAlt,
              borderColor: theme.colors.border,
              opacity: pressed ? 0.7 : 1,
            },
          ]}
        >
          <Ionicons name="ellipsis-vertical" size={20} color={theme.colors.text} />
        </Pressable>

        {showRobot && (
          <View style={styles.robotSlot}>
            <FlyingRobot size={46} onPress={() => router.push('/chat')} />
          </View>
        )}
      </View>

      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={close}>
        <Pressable style={[styles.backdrop, { backgroundColor: theme.colors.overlay }]} onPress={close}>
          <View
            style={[
              styles.menu,
              { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
            ]}
          >
            {menuItems.map((item, i) => (
              <Pressable
                key={item.label}
                onPress={item.action}
                style={({ pressed }) => [
                  styles.menuItem,
                  i < menuItems.length - 1 && {
                    borderBottomColor: theme.colors.border,
                    borderBottomWidth: StyleSheet.hairlineWidth,
                  },
                  { opacity: pressed ? 0.6 : 1 },
                ]}
              >
                <Ionicons name={item.icon} size={20} color={theme.colors.text} />
                <ThemedText variant="body" style={styles.menuLabel}>
                  {item.label}
                </ThemedText>
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    paddingBottom: 16,
  },
  titleArea: { flex: 1, paddingRight: 12 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  robotSlot: { marginLeft: 2, width: 48, alignItems: 'center' },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backdrop: {
    flex: 1,
    paddingTop: 96,
    paddingRight: 18,
    alignItems: 'flex-end',
  },
  menu: {
    width: 220,
    borderRadius: radius.md,
    borderWidth: 1,
    overflow: 'hidden',
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  menuLabel: { flex: 1 },
});
