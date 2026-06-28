import React, { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar, DetailHeader, ReactionButton, Screen, ThemedText, ZoomableImage } from '@/components';
import { useTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';
import { useAuth } from '@/context/AuthContext';
import { useAppData } from '@/context/AppDataContext';
import { Comment } from '@/types';
import { radius } from '@/theme/themes';

function relativeTime(createdAt: number, t: (k: any) => string) {
  const diff = Date.now() - createdAt;
  const mins = Math.floor(diff / (1000 * 60));
  if (mins < 60) return t('justNow');
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}${t('hoursAgo')}`;
  return `${Math.floor(hours / 24)}${t('daysAgo')}`;
}

function countComments(comments: Comment[]): number {
  return comments.reduce((total, comment) => total + 1 + countComments(comment.replies ?? []), 0);
}

export default function PostDetail() {
  const { theme } = useTheme();
  const { t, lang } = useLanguage();
  const { user } = useAuth();
  const { posts, reactToPost, reactToComment, addComment } = useAppData();
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const [draft, setDraft] = useState('');
  const [replyTarget, setReplyTarget] = useState<Comment | null>(null);
  const [sending, setSending] = useState(false);

  const post = posts.find((p) => p.id === id);

  if (!post) {
    return (
      <Screen>
        <DetailHeader title={t('discussion')} />
        <ThemedText variant="body">{t('emptyFeed')}</ThemedText>
      </Screen>
    );
  }

  const text = lang === 'ka' && post.textKa ? post.textKa : post.text;
  const authorName = user?.isGuest ? t('guestUser') : user?.name ?? t('farmer');
  const commentTotal = countComments(post.comments);

  const send = async () => {
    const value = draft.trim();
    if (!value || sending) return;
    setSending(true);
    try {
      await addComment(post.id, {
        author: authorName,
        text: value,
        parentId: replyTarget?.id,
      });
      setDraft('');
      setReplyTarget(null);
    } catch {
      Alert.alert(t('discussion'), t('chatError'));
    } finally {
      setSending(false);
    }
  };

  const renderComment = (comment: Comment, depth = 0, parentAuthor?: string) => (
    <View
      key={comment.id}
      style={[
        styles.commentBlock,
        depth > 0 && {
          marginLeft: Math.min(depth, 2) * 28,
          paddingLeft: 10,
          borderLeftWidth: StyleSheet.hairlineWidth,
          borderLeftColor: theme.colors.border,
        },
      ]}
    >
      <View style={styles.commentRow}>
        <Avatar name={comment.author} size={depth > 0 ? 30 : 36} />
        <View style={styles.commentContent}>
          {parentAuthor && (
            <ThemedText
              variant="caption"
              weight="700"
              color={theme.colors.primary}
              style={styles.replyContext}
            >
              {t('replyingTo')} {parentAuthor}
            </ThemedText>
          )}
          <View style={styles.commentTop}>
            <ThemedText variant="caption" weight="700" numberOfLines={1} style={styles.commentAuthor}>
              {comment.author}
            </ThemedText>
            <ThemedText variant="caption" color={theme.colors.textFaint}>
              {relativeTime(comment.createdAt, t)}
            </ThemedText>
          </View>
          <ThemedText variant="body" color={theme.colors.text} style={styles.commentText}>
            {comment.text}
          </ThemedText>
          <View style={styles.commentActions}>
            <ReactionButton
              compact
              counts={comment.reactions}
              selected={comment.myReaction}
              onSelect={(reaction) => void reactToComment(post.id, comment.id, reaction)}
            />
            <Pressable
              onPress={() => setReplyTarget(comment)}
              style={({ pressed }) => [styles.replyButton, { opacity: pressed ? 0.65 : 1 }]}
              hitSlop={6}
            >
              <Ionicons name="return-down-forward-outline" size={15} color={theme.colors.primary} />
              <ThemedText variant="caption" weight="700" color={theme.colors.primary}>
                {t('reply')}
              </ThemedText>
            </Pressable>
          </View>
        </View>
      </View>
      {(comment.replies ?? []).length > 0 && (
        <View style={styles.repliesHint}>
          <Ionicons name="chevron-down" size={14} color={theme.colors.textMuted} />
          <ThemedText variant="caption" weight="700" color={theme.colors.textMuted}>
            {(comment.replies ?? []).length} {t('repliesLabel')}
          </ThemedText>
        </View>
      )}
      {(comment.replies ?? []).map((reply) => renderComment(reply, depth + 1, comment.author))}
    </View>
  );

  return (
    <Screen padded={false}>
      <View style={styles.headerPad}>
        <DetailHeader title={t('discussion')} />
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
      >
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.postHeader}>
            <Avatar name={post.author} size={48} />
            <View style={styles.postHeaderText}>
              <ThemedText variant="subtitle" numberOfLines={1}>
                {post.author}
              </ThemedText>
              <View style={styles.metaRow}>
                {post.region && (
                  <>
                    <Ionicons name="location-outline" size={12} color={theme.colors.primary} />
                    <ThemedText variant="caption" color={theme.colors.primary} weight="600">
                      {post.region}
                    </ThemedText>
                    <ThemedText variant="caption" color={theme.colors.textFaint}>
                      ·
                    </ThemedText>
                  </>
                )}
                <ThemedText variant="caption" color={theme.colors.textFaint}>
                  {relativeTime(post.createdAt, t)}
                </ThemedText>
              </View>
            </View>
            {post.emoji && <ThemedText style={styles.emoji}>{post.emoji}</ThemedText>}
          </View>

          {text ? (
            <ThemedText variant="body" color={theme.colors.text} style={styles.postBody}>
              {text}
            </ThemedText>
          ) : null}

          {post.image && (
            <ZoomableImage
              uri={post.image}
              borderRadius={0}
              style={[styles.postImage, { width: screenWidth, marginLeft: -18 }]}
            />
          )}

          <View style={[styles.postActions, { borderColor: theme.colors.border }]}>
            <ReactionButton
              counts={post.reactions}
              selected={post.myReaction}
              onSelect={(reaction) => void reactToPost(post.id, reaction)}
            />
            <View style={styles.countRow}>
              <Ionicons name="chatbubble-outline" size={16} color={theme.colors.textMuted} />
              <ThemedText variant="caption" color={theme.colors.textMuted}>
                {commentTotal} {t('commentsLabel')}
              </ThemedText>
            </View>
          </View>

          <ThemedText variant="label" color={theme.colors.textMuted} style={styles.commentsLabel}>
            {t('comments')} · {commentTotal}
          </ThemedText>

          {post.comments.length === 0 ? (
            <ThemedText variant="muted" color={theme.colors.textFaint} style={styles.noComments}>
              {t('noComments')}
            </ThemedText>
          ) : (
            <View style={styles.commentList}>{post.comments.map((comment) => renderComment(comment))}</View>
          )}
        </ScrollView>

        <View
          style={[
            styles.composer,
            {
              backgroundColor: theme.colors.surface,
              borderTopColor: theme.colors.border,
              paddingBottom: (insets.bottom || 12) + 8,
            },
          ]}
        >
          {replyTarget && (
            <View style={[styles.replyBanner, { backgroundColor: theme.colors.primarySoft }]}>
              <ThemedText variant="caption" weight="700" color={theme.colors.primary} numberOfLines={1}>
                {t('reply')} {replyTarget.author}
              </ThemedText>
              <Pressable onPress={() => setReplyTarget(null)} hitSlop={8}>
                <Ionicons name="close" size={16} color={theme.colors.primary} />
              </Pressable>
            </View>
          )}
          <View style={styles.composerRow}>
            <View style={[styles.inputWrap, { backgroundColor: theme.colors.inputBackground, borderColor: theme.colors.border }]}>
              <TextInput
                value={draft}
                onChangeText={setDraft}
                placeholder={replyTarget ? `${t('reply')} ${replyTarget.author}...` : t('writeComment')}
                placeholderTextColor={theme.colors.textFaint}
                style={[styles.input, { color: theme.colors.text }]}
                multiline
              />
            </View>
            <Pressable
              onPress={send}
              disabled={!draft.trim() || sending}
              style={({ pressed }) => [
                styles.sendBtn,
                { backgroundColor: theme.colors.primary, opacity: !draft.trim() || sending ? 0.4 : pressed ? 0.8 : 1 },
              ]}
            >
              <Ionicons name="send" size={18} color={theme.colors.onPrimary} />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  headerPad: { paddingHorizontal: 18 },
  content: { paddingHorizontal: 18, paddingBottom: 20 },
  postHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  postHeaderText: { flex: 1 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  emoji: { fontSize: 24 },
  postBody: { marginTop: 14, lineHeight: 24, fontSize: 16 },
  postImage: { marginTop: 14 },
  postActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 16,
    paddingVertical: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  countRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  commentsLabel: { marginTop: 18, marginBottom: 14, textTransform: 'uppercase' },
  noComments: { marginBottom: 12 },
  commentList: { gap: 12 },
  commentBlock: {
    gap: 6,
    borderLeftWidth: 0,
    paddingLeft: 0,
  },
  commentRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  commentContent: { flex: 1 },
  replyContext: { marginBottom: 2 },
  commentTop: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2 },
  commentAuthor: { flex: 1 },
  commentText: { lineHeight: 20 },
  commentActions: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    flexWrap: 'wrap',
  },
  replyButton: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' },
  repliesHint: {
    marginLeft: 46,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  composer: {
    paddingHorizontal: 18,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  replyBanner: {
    height: 34,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  composerRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
  },
  inputWrap: {
    flex: 1,
    borderRadius: radius.lg,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === 'ios' ? 10 : 4,
    maxHeight: 120,
  },
  input: { fontSize: 15, lineHeight: 20, minHeight: 24 },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
