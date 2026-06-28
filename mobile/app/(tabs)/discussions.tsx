import React, { useState } from 'react';
import { Alert, Image, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import {
  Screen,
  ThemedText,
  AppHeader,
  Avatar,
  Button,
  PostCard,
} from '@/components';
import { useTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';
import { useAuth } from '@/context/AuthContext';
import { useAppData } from '@/context/AppDataContext';
import { radius } from '@/theme/themes';

export default function Discussions() {
  const { theme } = useTheme();
  const { t } = useLanguage();
  const { user } = useAuth();
  const { posts, addPost } = useAppData();
  const [composerOpen, setComposerOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [image, setImage] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);

  const authorName = user?.isGuest ? t('guestUser') : user?.name ?? t('farmer');
  const canPost = !!draft.trim() || !!image;

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.7,
    });
    if (!result.canceled && result.assets[0]?.uri) {
      setImage(result.assets[0].uri);
    }
  };

  const closeComposer = () => {
    if (posting) return;
    setComposerOpen(false);
    setDraft('');
    setImage(null);
  };

  const submit = async () => {
    if (!canPost || posting) return;
    setPosting(true);
    try {
      await addPost({
        author: authorName,
        text: draft.trim(),
        image: image ?? undefined,
        region: user?.isGuest ? undefined : user?.region,
      });
      setComposerOpen(false);
      setDraft('');
      setImage(null);
    } catch {
      Alert.alert(t('discussionsTitle'), t('chatError'));
    } finally {
      setPosting(false);
    }
  };

  return (
    <Screen scroll padded={false}>
      <View style={styles.headerWrap}>
        <AppHeader title={t('discussionsTitle')} subtitle={t('discussionsSubtitle')} />
      </View>

      <View style={styles.composerWrap}>
        <Pressable
          onPress={() => setComposerOpen(true)}
          style={({ pressed }) => [styles.composer, { opacity: pressed ? 0.7 : 1 }]}
        >
          <View style={styles.composerRow}>
            <Avatar name={authorName} uri={user?.avatar} size={42} />
            <View style={[styles.composerInput, { backgroundColor: theme.colors.inputBackground, borderColor: theme.colors.border }]}>
              <ThemedText variant="body" color={theme.colors.textFaint}>
                {t('whatsOnMind')}
              </ThemedText>
            </View>
            <Ionicons name="image-outline" size={22} color={theme.colors.primary} />
          </View>
        </Pressable>
      </View>

      {posts.length === 0 ? (
        <View style={styles.empty}>
          <ThemedText style={styles.emptyEmoji}>💬</ThemedText>
          <ThemedText variant="muted" color={theme.colors.textMuted} center>
            {t('emptyFeed')}
          </ThemedText>
        </View>
      ) : (
        <View style={styles.list}>
          {posts.map((post) => (
            <PostCard key={post.id} post={post} />
          ))}
        </View>
      )}

      <Modal
        visible={composerOpen}
        transparent
        animationType="slide"
        onRequestClose={closeComposer}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
          style={styles.modalRoot}
        >
          <Pressable style={[styles.backdrop, { backgroundColor: theme.colors.overlay }]} onPress={closeComposer} />
          <View style={[styles.sheet, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
            <View style={styles.sheetHeader}>
              <Pressable onPress={closeComposer} hitSlop={8} disabled={posting}>
                <ThemedText variant="body" color={theme.colors.textMuted}>
                  {t('cancel')}
                </ThemedText>
              </Pressable>
              <ThemedText variant="subtitle">{t('whatsOnMind')}</ThemedText>
              <View style={{ width: 48 }} />
            </View>

            <View style={styles.sheetBody}>
              <Avatar name={authorName} uri={user?.avatar} size={42} />
              <TextInput
                value={draft}
                onChangeText={setDraft}
                placeholder={t('writePost')}
                placeholderTextColor={theme.colors.textFaint}
                style={[styles.textArea, { color: theme.colors.text }]}
                multiline
                autoFocus
                textAlignVertical="top"
              />
            </View>

            {image && (
              <View style={styles.previewWrap}>
                <Image source={{ uri: image }} style={styles.preview} resizeMode="cover" />
                <Pressable
                  onPress={() => setImage(null)}
                  style={styles.removeImage}
                  hitSlop={6}
                >
                  <Ionicons name="close" size={18} color="#fff" />
                </Pressable>
              </View>
            )}

            <Pressable
              onPress={pickImage}
              disabled={posting}
              style={({ pressed }) => [
                styles.addPhoto,
                { borderColor: theme.colors.border, opacity: posting ? 0.5 : pressed ? 0.7 : 1 },
              ]}
            >
              <Ionicons name="image-outline" size={20} color={theme.colors.primary} />
              <ThemedText variant="label" color={theme.colors.primary}>
                {image ? t('changePhoto') : t('addPhoto')}
              </ThemedText>
            </Pressable>

            <Button label={t('post')} icon="send" onPress={submit} loading={posting} disabled={!canPost} />
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerWrap: { paddingHorizontal: 18 },
  composerWrap: { paddingHorizontal: 18, marginBottom: 6 },
  composer: { paddingVertical: 4 },
  composerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  composerInput: {
    flex: 1,
    height: 42,
    borderRadius: radius.pill,
    borderWidth: 1,
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  list: { gap: 0 },
  empty: { alignItems: 'center', paddingVertical: 70, paddingHorizontal: 18, gap: 12 },
  emptyEmoji: { fontSize: 46 },
  modalRoot: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject },
  sheet: {
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderWidth: 1,
    padding: 20,
    paddingBottom: 32,
    gap: 16,
  },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheetBody: { flexDirection: 'row', gap: 12 },
  textArea: {
    flex: 1,
    minHeight: 110,
    fontSize: 16,
    lineHeight: 23,
  },
  previewWrap: { position: 'relative' },
  preview: { width: '100%', height: 180, borderRadius: radius.md },
  removeImage: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addPhoto: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderStyle: 'dashed',
  },
});
