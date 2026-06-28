import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';
import { useAppData } from '@/context/AppDataContext';
import { Comment, Post } from '@/types';
import { Avatar } from './Avatar';
import { ReactionButton } from './ReactionButton';
import { ThemedText } from './Themed';
import { ZoomableImage } from './ZoomableImage';

interface PostCardProps {
  post: Post;
}

function useRelativeTime(createdAt: number) {
  const { t } = useLanguage();
  const diff = Date.now() - createdAt;
  const hours = Math.floor(diff / (1000 * 60 * 60));
  if (hours < 1) return t('justNow');
  if (hours < 24) return `${hours}${t('hoursAgo')}`;
  return `${Math.floor(hours / 24)}${t('daysAgo')}`;
}

function countComments(comments: Comment[]): number {
  return comments.reduce((total, comment) => total + 1 + countComments(comment.replies ?? []), 0);
}

export function PostCard({ post }: PostCardProps) {
  const { theme } = useTheme();
  const { t, lang } = useLanguage();
  const { reactToPost } = useAppData();
  const router = useRouter();
  const time = useRelativeTime(post.createdAt);
  const text = lang === 'ka' && post.textKa ? post.textKa : post.text;
  const openPost = () => router.push(`/post/${post.id}`);
  const commentTotal = countComments(post.comments);

  return (
    <View style={[styles.post, { borderBottomColor: theme.colors.border }]}>
      <Pressable onPress={openPost} style={styles.content}>
        <View style={styles.header}>
          <Avatar name={post.author} size={44} />
          <View style={styles.headerText}>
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
                {time}
              </ThemedText>
            </View>
          </View>
          {post.emoji && <ThemedText style={styles.emoji}>{post.emoji}</ThemedText>}
        </View>

        {text ? (
          <ThemedText variant="body" color={theme.colors.text} style={styles.body} numberOfLines={6}>
            {text}
          </ThemedText>
        ) : null}
      </Pressable>

      {post.image && <ZoomableImage uri={post.image} borderRadius={0} style={styles.image} />}

      <View style={styles.footer}>
        <ReactionButton
          counts={post.reactions}
          selected={post.myReaction}
          onSelect={(reaction) => void reactToPost(post.id, reaction)}
        />

        <Pressable
          onPress={openPost}
          style={({ pressed }) => [styles.action, { opacity: pressed ? 0.6 : 1 }]}
          hitSlop={6}
        >
          <Ionicons name="chatbubble-outline" size={19} color={theme.colors.textMuted} />
          <ThemedText variant="label" color={theme.colors.textMuted}>
            {commentTotal} {t('commentsLabel')}
          </ThemedText>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  post: {
    width: '100%',
    paddingTop: 16,
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    overflow: 'visible',
    zIndex: 1,
  },
  content: { paddingHorizontal: 18 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headerText: { flex: 1 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  emoji: { fontSize: 22 },
  body: { marginTop: 12, lineHeight: 23 },
  image: { marginTop: 12 },
  footer: {
    paddingHorizontal: 18,
    paddingTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
