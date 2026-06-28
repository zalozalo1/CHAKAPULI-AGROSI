import React, { useRef, useState } from 'react';
import { Alert, Image, Platform, Pressable, StyleSheet, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import type { CameraType } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { useIsFocused } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ThemedText, Button } from '@/components';
import { useTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';
import { useAuth } from '@/context/AuthContext';
import { useAppData } from '@/context/AppDataContext';
import { radius } from '@/theme/themes';

export default function CameraScreen() {
  const { theme } = useTheme();
  const { t } = useLanguage();
  const { user } = useAuth();
  const { addPost } = useAppData();
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();
  const router = useRouter();

  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView>(null);
  const [facing, setFacing] = useState<CameraType>('back');
  const [torch, setTorch] = useState(false);
  const [captured, setCaptured] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);

  const isWeb = Platform.OS === 'web';

  const takePhoto = async () => {
    try {
      const photo = await cameraRef.current?.takePictureAsync({ quality: 0.7 });
      if (photo?.uri) setCaptured(photo.uri);
    } catch {
      Alert.alert(t('camera'), t('noCameraWeb'));
    }
  };

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.7,
    });
    if (!result.canceled && result.assets[0]?.uri) {
      setCaptured(result.assets[0].uri);
    }
  };

  const askAssistant = () => {
    if (!captured) return;
    const uri = captured;
    setCaptured(null);
    router.push({ pathname: '/chat', params: { image: uri, kindwise: '1' } });
  };

  const shareToFeed = async () => {
    if (!captured || sharing) return;
    const authorName = user?.isGuest ? t('guestUser') : user?.name ?? t('farmer');
    setSharing(true);
    try {
      await addPost({
        author: authorName,
        text: '',
        image: captured,
        region: user?.isGuest ? undefined : user?.region,
      });
      setCaptured(null);
      Alert.alert(t('camera'), t('photoAddedToFeed'), [
        { text: t('ok'), onPress: () => router.push('/(tabs)/discussions') },
      ]);
    } catch {
      Alert.alert(t('camera'), t('chatError'));
    } finally {
      setSharing(false);
    }
  };

  // ---- Permission gate ----
  if (!permission) {
    return <View style={[styles.fill, { backgroundColor: '#000' }]} />;
  }

  if (!permission.granted && !isWeb) {
    return (
      <View style={[styles.fill, styles.center, { backgroundColor: theme.colors.background, padding: 28 }]}>
        <View style={[styles.permIcon, { backgroundColor: theme.colors.primarySoft }]}>
          <Ionicons name="camera-outline" size={36} color={theme.colors.primary} />
        </View>
        <ThemedText variant="heading" center style={{ marginTop: 18 }}>
          {t('cameraPermissionTitle')}
        </ThemedText>
        <ThemedText variant="muted" color={theme.colors.textMuted} center style={{ marginTop: 8 }}>
          {t('cameraPermissionText')}
        </ThemedText>
        <Button
          label={t('grantPermission')}
          icon="camera"
          onPress={requestPermission}
          style={{ marginTop: 24 }}
          fullWidth={false}
        />
        <Pressable onPress={pickImage} style={{ marginTop: 18 }} hitSlop={8}>
          <ThemedText variant="label" color={theme.colors.primary}>
            {t('upload')}
          </ThemedText>
        </Pressable>
      </View>
    );
  }

  // ---- Captured preview ----
  if (captured) {
    return (
      <View style={[styles.fill, { backgroundColor: '#000' }]}>
        <StatusBar style="light" />
        <Image source={{ uri: captured }} style={styles.fill} resizeMode="contain" />
        <View style={[styles.previewBar, { paddingBottom: insets.bottom + 145 }]}>
          <Pressable
            onPress={askAssistant}
            style={({ pressed }) => [styles.previewBtnWide, { backgroundColor: theme.colors.primary, opacity: pressed ? 0.85 : 1 }]}
          >
            <Ionicons name="leaf" size={18} color={theme.colors.onPrimary} />
            <ThemedText variant="body" weight="700" color={theme.colors.onPrimary}>
              {t('diagnosisTitle')}
            </ThemedText>
          </Pressable>
          <View style={styles.previewRow}>
            <Pressable
              onPress={() => setCaptured(null)}
              style={({ pressed }) => [styles.previewBtn, styles.retakeBtn, { opacity: pressed ? 0.8 : 1 }]}
            >
              <Ionicons name="refresh" size={18} color="#fff" />
              <ThemedText variant="body" weight="700" color="#fff">
                {t('retake')}
              </ThemedText>
            </Pressable>
            <Pressable
              onPress={shareToFeed}
              disabled={sharing}
              style={({ pressed }) => [styles.previewBtn, styles.retakeBtn, { opacity: sharing ? 0.5 : pressed ? 0.8 : 1 }]}
            >
              <Ionicons name="send" size={18} color="#fff" />
              <ThemedText variant="body" weight="700" color="#fff">
                {t('addToFeed')}
              </ThemedText>
            </Pressable>
          </View>
        </View>
      </View>
    );
  }

  // ---- Live camera ----
  return (
    <View style={[styles.fill, { backgroundColor: '#000' }]}>
      <StatusBar style="light" />
      {isFocused && (
        <CameraView ref={cameraRef} style={styles.fill} facing={facing} enableTorch={torch} />
      )}

      {/* Top bar */}
      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <View style={styles.badge}>
          <Ionicons name="camera" size={16} color="#fff" />
          <ThemedText variant="label" color="#fff">
            {t('cameraTitle')}
          </ThemedText>
        </View>
        <Pressable
          onPress={() => setFacing((f) => (f === 'back' ? 'front' : 'back'))}
          style={styles.roundBtn}
          hitSlop={8}
        >
          <Ionicons name="camera-reverse-outline" size={24} color="#fff" />
        </Pressable>
      </View>

      {isWeb && (
        <View style={styles.webNote}>
          <ThemedText variant="caption" color="#fff" center>
            {t('noCameraWeb')}
          </ThemedText>
        </View>
      )}

      {/* Bottom controls: flashlight + capture + upload */}
      <View style={[styles.controls, { paddingBottom: insets.bottom + 145 }]}>
        <View style={styles.controlItem}>
          <Pressable
            onPress={() => setTorch((v) => !v)}
            style={[styles.sideBtn, torch && { backgroundColor: theme.colors.primary }]}
            hitSlop={8}
          >
            <Ionicons name={torch ? 'flashlight' : 'flashlight-outline'} size={24} color="#fff" />
          </Pressable>
          <ThemedText variant="caption" color="#fff" style={styles.controlLabel}>
            {t('flashlight')}
          </ThemedText>
        </View>

        <Pressable onPress={takePhoto} style={styles.shutterOuter} hitSlop={6}>
          <View style={styles.shutterInner} />
        </Pressable>

        <View style={styles.controlItem}>
          <Pressable onPress={pickImage} style={styles.sideBtn} hitSlop={8}>
            <Ionicons name="image-outline" size={24} color="#fff" />
          </Pressable>
          <ThemedText variant="caption" color="#fff" style={styles.controlLabel}>
            {t('upload')}
          </ThemedText>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  permIcon: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  roundBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  webNote: {
    position: 'absolute',
    top: '46%',
    left: 24,
    right: 24,
    backgroundColor: 'rgba(0,0,0,0.45)',
    padding: 12,
    borderRadius: radius.md,
  },
  controls: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 24,
  },
  controlItem: { alignItems: 'center', gap: 6, width: 72 },
  controlLabel: { textAlign: 'center' },
  sideBtn: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  shutterOuter: {
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 4,
    borderColor: 'rgba(255,255,255,0.85)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#fff',
  },
  previewBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'column',
    gap: 12,
    paddingHorizontal: 24,
  },
  previewRow: {
    flexDirection: 'row',
    gap: 12,
  },
  previewBtnWide: {
    height: 52,
    borderRadius: radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  previewBtn: {
    flex: 1,
    height: 52,
    borderRadius: radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  retakeBtn: {
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.4)',
  },
});
