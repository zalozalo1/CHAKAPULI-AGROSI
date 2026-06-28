import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { ThemedText, FlyingRobot, ProductCarousel } from '@/components';
import { useTheme } from '@/context/ThemeContext';
import { useLanguage } from '@/context/LanguageContext';
import { useAuth } from '@/context/AuthContext';
import { AgentActivityStep, ChatMessage } from '@/types';
import { suggestedQuestions } from '@/data/ai';
import type { BackendChatMessage, BackendChatSession, StreamStatus } from '@/api/chat';
import { createSession, getMessages, listSessions, streamDiagnosis, streamMessage } from '@/api/chat';
import { radius } from '@/theme/themes';

function now() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatTime(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return now();
  return parsed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

const PHOTO_PLACEHOLDER = '[Plant photo sent for diagnosis]';
const PRODUCT_CAROUSEL_MARKER = '[[PRODUCT_CAROUSEL]]';

function paramEnabled(value?: string | string[]) {
  const raw = Array.isArray(value) ? value[0] : value;
  return !!raw && raw !== '0' && raw !== 'false' && raw !== 'no';
}

function paramValue(value?: string | string[]) {
  return Array.isArray(value) ? value[0] : value;
}

function formatSessionDate(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function mapBackendMessage(message: BackendChatMessage): ChatMessage {
  const text =
    message.message_type === 'image'
      ? message.content.replace(PHOTO_PLACEHOLDER, '').trim()
      : message.content;

  return {
    id: message.id,
    role: message.role,
    text,
    time: formatTime(message.created_at),
    image: message.image_url ?? undefined,
    report: message.diagnosis_report ?? undefined,
    products: message.products ?? undefined,
  };
}

let idCounter = 0;
function uid(prefix: string) {
  idCounter += 1;
  return `${prefix}${Date.now()}_${idCounter}`;
}

export default function Chat() {
  const { theme, isDark } = useTheme();
  const { t, lang } = useLanguage();
  const { accessToken } = useAuth();
  const router = useRouter();
  const params = useLocalSearchParams<{ image?: string; kindwise?: string; useKindwise?: string; new?: string }>();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollView>(null);

  const greetingMessage = useCallback(
    (): ChatMessage => ({ id: 'm0', role: 'assistant', text: t('aiGreeting'), time: now() }),
    [t],
  );

  const [messages, setMessages] = useState<ChatMessage[]>(() => [greetingMessage()]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sessions, setSessions] = useState<BackendChatSession[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyReady, setHistoryReady] = useState(false);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [useKindwise, setUseKindwise] = useState(false);

  const canChat = !!accessToken;
  const abortRef = useRef<(() => void) | null>(null);
  const handledImageRef = useRef(false);
  const handledNewChatKeyRef = useRef<string | undefined>(undefined);

  const scrollToEnd = () => setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);

  useEffect(() => {
    scrollToEnd();
  }, [messages]);

  // Abort any in-flight stream when leaving the screen.
  useEffect(() => () => abortRef.current?.(), []);

  useEffect(() => {
    let cancelled = false;

    if (!canChat) {
      setSessionId(null);
      setSessions([]);
      setMessages([greetingMessage()]);
      setUseKindwise(false);
      setHistoryReady(true);
      setHistoryLoading(false);
      return () => {
        cancelled = true;
      };
    }

    setHistoryLoading(true);
    setHistoryReady(false);

    (async () => {
      try {
        const sessions = await listSessions(accessToken!);
        if (cancelled) return;
        setSessions(sessions);

        const newChatKey = paramValue(params.new);
        if (paramEnabled(params.new) && handledNewChatKeyRef.current !== newChatKey) {
          handledNewChatKeyRef.current = newChatKey;
          const session = await createSession(accessToken!);
          if (cancelled) return;
          setSessionId(session.id);
          setSessions([session, ...sessions.filter((s) => s.id !== session.id)]);
          setSelectedImage(null);
          setUseKindwise(false);
          setInput('');
          setMessages([greetingMessage()]);
          return;
        }

        const latest = sessions[0];
        if (!latest) {
          setSessionId(null);
          setMessages([greetingMessage()]);
          return;
        }

        setSessionId(latest.id);
        const history = await getMessages(accessToken!, latest.id);
        if (cancelled) return;
        setMessages(history.length ? history.map(mapBackendMessage) : [greetingMessage()]);
      } catch (err) {
        const detail = err instanceof Error ? err.message : t('chatError');
        console.warn('Chat history load failed:', detail);
        if (!cancelled) setMessages([greetingMessage()]);
      } finally {
        if (!cancelled) {
          setHistoryLoading(false);
          setHistoryReady(true);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [accessToken, canChat, greetingMessage, params.new, t]);

  const activityLabel = (kind: string) => {
    if (kind === 'preparing_context') return t('preparingContext');
    if (kind === 'planning') return t('agentPlanning');
    if (kind === 'web_search') return t('searchingWeb');
    if (kind === 'weather') return t('fieldWeatherTitle');
    if (kind === 'environment') return t('checkingRegion');
    if (kind === 'query') return t('checkingRegion');
    if (kind === 'product_search') return t('searchingProducts');
    if (kind === 'reviewing_results') return t('readingResults');
    if (kind === 'answering') return t('writingAnswer');
    if (kind === 'diagnosis') return t('analyzingPlant');
    return t('thinking');
  };

  const activityDetail = (status: StreamStatus) => {
    const detail = (status.detail || '').trim();
    if (!detail || ['analyzing', 'choosing_next_step', 'loading_profile_and_history', 'writing_response'].includes(detail)) {
      return undefined;
    }
    if (detail === 'regional_data') return t('checkingRegion');
    if (detail === 'web_search_results') return t('searchingWeb');
    if (detail === 'weather_forecast') return t('fieldWeatherTitle');
    if (detail === 'land_environment') return t('checkingRegion');
    if (detail === 'product_matches') return t('searchingProducts');
    if (detail === 'diagnosis_report') return t('diagnosisTitle');
    return detail.replace(/_/g, ' ');
  };

  const makeActivityStep = (status: StreamStatus): AgentActivityStep => ({
    key: `${status.kind}:${status.detail || ''}`,
    label: activityLabel(status.kind),
    detail: activityDetail(status),
  });

  const ensureSession = async (): Promise<string> => {
    if (sessionId) return sessionId;
    const session = await createSession(accessToken!);
    setSessionId(session.id);
    setSessions((prev) => [session, ...prev.filter((s) => s.id !== session.id)]);
    return session.id;
  };

  const updateMessage = (id: string, patch: Partial<ChatMessage>) =>
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));

  const appendActivity = (id: string, status: StreamStatus) => {
    const step = makeActivityStep(status);
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== id || !m.pending || m.text) return m;
        const current = m.activity ?? [];
        const last = current[current.length - 1];
        if (last?.key === step.key) return m;
        return {
          ...m,
          activity: [...current.map((item) => ({ ...item, done: true })), step],
        };
      }),
    );
  };

  const refreshSessions = async () => {
    if (!accessToken) return;
    const nextSessions = await listSessions(accessToken);
    setSessions(nextSessions);
  };

  const openHistory = async () => {
    setHistoryOpen(true);
    if (!canChat || busy) return;
    try {
      await refreshSessions();
    } catch (err) {
      const detail = err instanceof Error ? err.message : t('chatError');
      console.warn('Chat sessions refresh failed:', detail);
    }
  };

  const loadSession = async (nextSessionId: string) => {
    if (!accessToken || busy || historyLoading) return;
    if (nextSessionId === sessionId) {
      setHistoryOpen(false);
      return;
    }

    setHistoryOpen(false);
    setHistoryLoading(true);
    setSelectedImage(null);
    setUseKindwise(false);
    setInput('');
    try {
      const history = await getMessages(accessToken, nextSessionId);
      setSessionId(nextSessionId);
      setMessages(history.length ? history.map(mapBackendMessage) : [greetingMessage()]);
    } catch (err) {
      const detail = err instanceof Error ? err.message : t('chatError');
      console.warn('Chat session load failed:', detail);
    } finally {
      setHistoryLoading(false);
      setHistoryReady(true);
    }
  };

  const startNewChat = async () => {
    if (!accessToken || busy || historyLoading) return;

    setHistoryOpen(false);
    setHistoryLoading(true);
    setSelectedImage(null);
    setUseKindwise(false);
    setInput('');
    try {
      const session = await createSession(accessToken);
      setSessionId(session.id);
      setSessions((prev) => [session, ...prev.filter((s) => s.id !== session.id)]);
      setMessages([greetingMessage()]);
    } catch (err) {
      const detail = err instanceof Error ? err.message : t('chatError');
      console.warn('New chat creation failed:', detail);
    } finally {
      setHistoryLoading(false);
      setHistoryReady(true);
    }
  };

  const pickChatImage = async () => {
    if (!canChat || busy || historyLoading) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.7,
    });
    if (!result.canceled && result.assets[0]?.uri) {
      setUseKindwise(false);
      setSelectedImage(result.assets[0].uri);
    }
  };

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || busy || !canChat || historyLoading) return;

    setInput('');
    const userMsg: ChatMessage = { id: uid('u'), role: 'user', text: trimmed, time: now() };
    const pendingId = uid('a');
    const pendingMsg: ChatMessage = {
      id: pendingId,
      role: 'assistant',
      text: '',
      time: now(),
      pending: true,
      activity: [makeActivityStep({ kind: 'preparing_context', detail: 'loading_profile_and_history' })],
    };
    setMessages((prev) => [...prev, userMsg, pendingMsg]);
    setBusy(true);

    try {
      const sid = await ensureSession();
      abortRef.current = streamMessage(accessToken!, sid, trimmed, {
        onStatus: (s) => appendActivity(pendingId, s),
        onProducts: (products) => updateMessage(pendingId, { products }),
        onToken: (tok) =>
          setMessages((prev) =>
            prev.map((m) => (m.id === pendingId ? { ...m, text: m.text + tok, activity: [] } : m)),
          ),
        onDone: () => {
          updateMessage(pendingId, { pending: false, activity: [] });
          refreshSessions().catch((refreshErr) => {
            const detail = refreshErr instanceof Error ? refreshErr.message : t('chatError');
            console.warn('Chat sessions refresh failed:', detail);
          });
          setBusy(false);
          abortRef.current = null;
        },
        onError: (detail) => {
          console.warn('Chat stream error:', detail);
          setMessages((prev) =>
            prev.map((m) =>
              m.id === pendingId
                ? { ...m, pending: false, activity: [], error: !m.text, text: m.text || detail || t('chatError') }
                : m,
            ),
          );
          setBusy(false);
          abortRef.current = null;
        },
      });
    } catch (err) {
      const detail = err instanceof Error ? err.message : t('chatError');
      console.warn('Chat send error:', detail);
      updateMessage(pendingId, { pending: false, activity: [], error: true, text: detail });
      setBusy(false);
    }
  };

  const handleDiagnose = async (uri: string, note = '', kindwiseOverride = useKindwise) => {
    if (!canChat || busy || historyLoading) return;

    const trimmedNote = note.trim();
    setInput('');
    setSelectedImage(null);

    const userId = uid('u');
    const userMsg: ChatMessage = { id: userId, role: 'user', text: trimmedNote, image: uri, time: now() };
    const pendingId = uid('a');
    const pendingMsg: ChatMessage = {
      id: pendingId,
      role: 'assistant',
      text: '',
      time: now(),
      pending: true,
      activity: [makeActivityStep({ kind: 'diagnosis', detail: 'analyzing' })],
    };
    setMessages((prev) => [...prev, userMsg, pendingMsg]);
    setBusy(true);

    abortRef.current = streamDiagnosis(accessToken!, uri, sessionId ?? undefined, trimmedNote || undefined, kindwiseOverride, {
      onStatus: (s) => appendActivity(pendingId, s),
      onSession: (sid, imageUrl) => {
        setSessionId(sid);
        if (imageUrl) updateMessage(userId, { image: imageUrl });
      },
      onProducts: (products) => updateMessage(pendingId, { products }),
      onToken: (tok) =>
        setMessages((prev) =>
          prev.map((m) => (m.id === pendingId ? { ...m, text: m.text + tok, activity: [] } : m)),
        ),
      onDone: (result) => {
        setSessionId(result.session_id);
        if (result.image_url) updateMessage(userId, { image: result.image_url });
        updateMessage(pendingId, {
          pending: false,
          activity: [],
          report: result.report,
          products: result.products,
        });
        refreshSessions().catch((refreshErr) => {
          const detail = refreshErr instanceof Error ? refreshErr.message : t('chatError');
          console.warn('Chat sessions refresh failed:', detail);
        });
        setBusy(false);
        abortRef.current = null;
      },
      onError: (detail) => {
        console.warn('Diagnosis failed:', detail);
        updateMessage(pendingId, {
          pending: false,
          activity: [],
          error: true,
          text: `${t('diagnosisFailed')} (${detail})`,
        });
        setBusy(false);
        abortRef.current = null;
      },
    });
  };

  // If we arrived here from the camera with a photo, preload it and let the user choose
  // the final Kindwise setting before sending.
  useEffect(() => {
    if (params.image && !handledImageRef.current && canChat && historyReady) {
      handledImageRef.current = true;
      const shouldUseKindwise = paramEnabled(params.kindwise) || paramEnabled(params.useKindwise);
      setUseKindwise(shouldUseKindwise);
      setSelectedImage(params.image);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.image, canChat, historyReady]);

  const submitCurrent = () => {
    if (selectedImage) handleDiagnose(selectedImage, input);
    else sendMessage(input);
  };

  const canSubmit = canChat && !busy && !historyLoading && (!!input.trim() || !!selectedImage);
  const showSuggestions = canChat && !historyLoading && messages.length <= 1 && !busy;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.colors.background }]} edges={['top']}>
      <StatusBar style={isDark ? 'light' : 'dark'} />

      {/* Header */}
      <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
        <View style={styles.headerSide}>
          <Pressable onPress={() => router.back()} hitSlop={8} style={styles.closeBtn}>
            <Ionicons name="chevron-down" size={24} color={theme.colors.text} />
          </Pressable>
        </View>
        <View style={styles.headerCenter}>
          <FlyingRobot size={40} showSpark={false} />
          <View>
            <ThemedText variant="subtitle">{t('aiName')} 🌿</ThemedText>
            <View style={styles.onlineRow}>
              <View style={[styles.dot, { backgroundColor: theme.colors.success }]} />
              <ThemedText variant="caption" color={theme.colors.success}>
                {t('online')}
              </ThemedText>
            </View>
          </View>
        </View>
        <View style={[styles.headerSide, styles.headerActions]}>
          <Pressable
            onPress={startNewChat}
            disabled={!canChat || busy || historyLoading}
            hitSlop={8}
            style={({ pressed }) => [
              styles.closeBtn,
              { opacity: pressed ? 0.7 : canChat && !busy && !historyLoading ? 1 : 0.35 },
            ]}
          >
            <Ionicons name="add-circle-outline" size={24} color={theme.colors.text} />
          </Pressable>
          <Pressable
            onPress={openHistory}
            disabled={!canChat}
            hitSlop={8}
            style={({ pressed }) => [styles.closeBtn, { opacity: pressed ? 0.7 : canChat ? 1 : 0.35 }]}
          >
            <Ionicons name="time-outline" size={23} color={theme.colors.text} />
          </Pressable>
        </View>
      </View>

      <Modal visible={historyOpen} animationType="slide" transparent onRequestClose={() => setHistoryOpen(false)}>
        <View style={[styles.modalOverlay, { backgroundColor: theme.colors.overlay }]}>
          <Pressable style={styles.modalBackdrop} onPress={() => setHistoryOpen(false)} />
          <View style={[styles.historyPanel, { backgroundColor: theme.colors.surface }]}>
            <View style={[styles.historyHeader, { borderBottomColor: theme.colors.border }]}>
              <ThemedText variant="subtitle">{t('chatHistory')}</ThemedText>
              <Pressable onPress={() => setHistoryOpen(false)} style={styles.historyIconBtn} hitSlop={8}>
                <Ionicons name="close" size={22} color={theme.colors.text} />
              </Pressable>
            </View>

            <Pressable
              onPress={startNewChat}
              disabled={busy || historyLoading}
              style={({ pressed }) => [
                styles.newChatBtn,
                { backgroundColor: theme.colors.primary, opacity: pressed ? 0.85 : busy || historyLoading ? 0.55 : 1 },
              ]}
            >
              <Ionicons name="add" size={20} color={theme.colors.onPrimary} />
              <ThemedText variant="body" weight="700" color={theme.colors.onPrimary}>
                {t('newChat')}
              </ThemedText>
            </Pressable>

            <ScrollView style={styles.historyList} contentContainerStyle={styles.historyListContent}>
              {sessions.length === 0 ? (
                <ThemedText variant="body" color={theme.colors.textMuted} center style={styles.emptyHistory}>
                  {t('noChatHistory')}
                </ThemedText>
              ) : (
                sessions.map((session) => {
                  const active = session.id === sessionId;
                  return (
                    <Pressable
                      key={session.id}
                      onPress={() => loadSession(session.id)}
                      disabled={busy || historyLoading}
                      style={({ pressed }) => [
                        styles.historyItem,
                        {
                          backgroundColor: active ? theme.colors.primarySoft : theme.colors.surfaceAlt,
                          borderColor: active ? theme.colors.primary : theme.colors.border,
                          opacity: pressed ? 0.75 : busy || historyLoading ? 0.55 : 1,
                        },
                      ]}
                    >
                      <View style={styles.historyItemMain}>
                        <ThemedText variant="body" weight="700">
                          {session.title || t('newChat')}
                        </ThemedText>
                        <ThemedText variant="caption" color={theme.colors.textMuted}>
                          {formatSessionDate(session.updated_at || session.created_at)}
                        </ThemedText>
                      </View>
                      {active ? (
                        <View style={[styles.currentBadge, { backgroundColor: theme.colors.primary }]}>
                          <ThemedText variant="caption" color={theme.colors.onPrimary} weight="700">
                            {t('currentChat')}
                          </ThemedText>
                        </View>
                      ) : (
                        <Ionicons name="chevron-forward" size={18} color={theme.colors.textFaint} />
                      )}
                    </Pressable>
                  );
                })
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={0}
      >
        <ScrollView
          ref={scrollRef}
          style={styles.flex}
          contentContainerStyle={styles.messages}
          showsVerticalScrollIndicator={false}
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          keyboardShouldPersistTaps="handled"
        >
          {historyLoading && (
            <View style={[styles.bubbleRow, styles.rowStart]}>
              <View style={[styles.bubble, styles.assistantBubble, { backgroundColor: theme.colors.surfaceAlt }]}>
                <ThemedText variant="body" color={theme.colors.textMuted}>
                  {t('loading')}
                </ThemedText>
              </View>
            </View>
          )}

          {messages.map((m) => (
            <Bubble key={m.id} message={m} />
          ))}

          {showSuggestions && (
            <View style={styles.suggestions}>
              <ThemedText variant="label" color={theme.colors.textMuted} style={styles.suggestTitle}>
                {t('suggestedQuestions')}
              </ThemedText>
              {suggestedQuestions.map((s, i) => {
                const label = lang === 'ka' ? s.ka : s.en;
                return (
                  <Pressable
                    key={i}
                    onPress={() => sendMessage(label)}
                    style={({ pressed }) => [
                      styles.suggestChip,
                      {
                        backgroundColor: theme.colors.surfaceAlt,
                        borderColor: theme.colors.border,
                        opacity: pressed ? 0.7 : 1,
                      },
                    ]}
                  >
                    <Ionicons name="sparkles-outline" size={15} color={theme.colors.primary} />
                    <ThemedText variant="body" style={styles.suggestText}>
                      {label}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>
          )}
        </ScrollView>

        {!canChat && (
          <View style={[styles.notice, { backgroundColor: theme.colors.surfaceAlt }]}>
            <Ionicons name="lock-closed-outline" size={15} color={theme.colors.textMuted} />
            <ThemedText variant="caption" color={theme.colors.textMuted}>
              {t('signInToChat')}
            </ThemedText>
          </View>
        )}

        {/* Input bar */}
        <View
          style={[
            styles.inputBar,
            { backgroundColor: theme.colors.surface, borderTopColor: theme.colors.border },
            { paddingBottom: Math.max(insets.bottom + 10, Platform.OS === 'ios' ? 12 : 14) },
          ]}
        >
          {selectedImage && (
            <View
              style={[
                styles.preview,
                { backgroundColor: theme.colors.inputBackground, borderColor: theme.colors.border },
              ]}
            >
              <Image source={{ uri: selectedImage }} style={styles.previewImage} />
              <View style={styles.previewText}>
                <ThemedText variant="label">{t('diagnosisTitle')}</ThemedText>
                <ThemedText variant="caption" color={theme.colors.textMuted}>
                  {t('photoSent')}
                </ThemedText>
                <Pressable
                  onPress={() => setUseKindwise((value) => !value)}
                  disabled={busy || historyLoading}
                  style={({ pressed }) => [
                    styles.kindwiseToggle,
                    {
                      backgroundColor: useKindwise ? theme.colors.primary : '#111111',
                      borderColor: useKindwise ? theme.colors.primary : '#111111',
                      opacity: pressed ? 0.75 : busy || historyLoading ? 0.55 : 1,
                    },
                  ]}
                >
                  <Ionicons
                    name="leaf"
                    size={14}
                    color="#FFFFFF"
                  />
                  <ThemedText
                    variant="caption"
                    color="#FFFFFF"
                    weight="700"
                  >
                    მცენარის ღრმა დიაგნოზი
                  </ThemedText>
                </Pressable>
              </View>
              <Pressable
                onPress={() => {
                  setSelectedImage(null);
                  setUseKindwise(false);
                }}
                style={styles.previewRemove}
                hitSlop={8}
              >
                <Ionicons name="close" size={18} color={theme.colors.textMuted} />
              </Pressable>
            </View>
          )}

          <View style={styles.inputRow}>
            <Pressable
              onPress={pickChatImage}
              disabled={!canChat || busy || historyLoading}
              style={({ pressed }) => [
                styles.attachBtn,
                { backgroundColor: theme.colors.surfaceAlt, opacity: pressed ? 0.8 : 1 },
              ]}
            >
              <Ionicons
                name={selectedImage ? 'leaf' : 'image-outline'}
                size={21}
                color={canChat && !busy && !historyLoading ? theme.colors.primary : theme.colors.textFaint}
              />
            </Pressable>
            <View
              style={[
                styles.inputWrap,
                { backgroundColor: theme.colors.inputBackground, borderColor: theme.colors.border },
              ]}
            >
              <TextInput
                style={[styles.input, { color: theme.colors.text }]}
                value={input}
                onChangeText={setInput}
                placeholder={selectedImage ? t('diagnosisTitle') : t('chatPlaceholder')}
                placeholderTextColor={theme.colors.textFaint}
                editable={canChat && !busy && !historyLoading}
                multiline
                onSubmitEditing={submitCurrent}
              />
            </View>
            <Pressable
              onPress={submitCurrent}
              disabled={!canSubmit}
              style={({ pressed }) => [
                styles.sendBtn,
                {
                  backgroundColor: canSubmit ? theme.colors.primary : theme.colors.surfaceAlt,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <Ionicons
                name="send"
                size={20}
                color={canSubmit ? theme.colors.onPrimary : theme.colors.textFaint}
              />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function hideStreamingMarkerPrefix(text: string) {
  for (let i = PRODUCT_CAROUSEL_MARKER.length - 1; i > 0; i -= 1) {
    if (text.endsWith(PRODUCT_CAROUSEL_MARKER.slice(0, i))) {
      return text.slice(0, -i);
    }
  }
  return text;
}

function normalizeCarouselMarkers(text: string) {
  return text
    .replace(/<\s*\/?\s*product[-_\s]?carousel\s*\/?\s*>/gi, PRODUCT_CAROUSEL_MARKER)
    .replace(/<\s*\/?\s*products\s*\/?\s*>/gi, PRODUCT_CAROUSEL_MARKER);
}

function stripHistoryScaffold(text: string) {
  const stripped = text.replace(/^\s*\[(?:USER|ASSISTANT|SYSTEM|TOOL)\b[^\]]*\]\s*/i, '').trimStart();
  return stripped.replace(/^Text:\s*/i, '').trimStart();
}

function coerceAgentJsonText(text: string) {
  const original = text.trim();
  const trimmed = stripHistoryScaffold(original);
  const strippedScaffold = trimmed !== original;
  if (!trimmed) return '';

  let candidate = trimmed;
  const fence = candidate.match(/^```\s*(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fence) candidate = fence[1].trim();
  if (candidate.toLowerCase().startsWith('json')) candidate = candidate.slice(4).trim();
  if (!candidate.startsWith('{')) return strippedScaffold ? trimmed : text;

  try {
    const parsed = JSON.parse(candidate);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return text;
    const obj = parsed as Record<string, unknown>;
    for (const key of ['content', 'answer', 'text', 'message']) {
      const value = obj[key];
      if (typeof value === 'string' && value.trim()) return value;
    }
    if ('action' in obj || 'content' in obj) return '';
  } catch {
    return strippedScaffold ? trimmed : text;
  }
  return strippedScaffold ? trimmed : text;
}

function splitAssistantText(text: string) {
  const cleanText = hideStreamingMarkerPrefix(normalizeCarouselMarkers(coerceAgentJsonText(text)));
  return {
    hasMarker: cleanText.includes(PRODUCT_CAROUSEL_MARKER),
    parts: cleanText.split(PRODUCT_CAROUSEL_MARKER),
  };
}

function decodeTextEntities(text: string) {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function sanitizeAssistantText(text: string) {
  return decodeTextEntities(text)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p\s*>/gi, '\n\n')
    .replace(/<li\s*>/gi, '- ')
    .replace(/<\/li\s*>/gi, '\n')
    .replace(/<\/?[^>]+>/g, '')
    .replace(/\r\n?/g, '\n');
}

function inlinePieces(text: string) {
  const pieces: { text: string; bold?: boolean; code?: boolean }[] = [];
  const pattern = /(\*\*[^*]+?\*\*|__[^_]+?__|`[^`]+?`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text))) {
    if (match.index > lastIndex) {
      pieces.push({ text: text.slice(lastIndex, match.index) });
    }
    const raw = match[0];
    if (raw.startsWith('`')) {
      pieces.push({ text: raw.slice(1, -1), code: true });
    } else {
      pieces.push({ text: raw.slice(2, -2), bold: true });
    }
    lastIndex = match.index + raw.length;
  }

  if (lastIndex < text.length) {
    pieces.push({ text: text.slice(lastIndex) });
  }
  return pieces;
}

function InlineMarkup({ text, color }: { text: string; color: string }) {
  const { theme } = useTheme();
  return (
    <>
      {inlinePieces(text).map((piece, idx) => (
        <Text
          key={idx}
          style={[
            { color },
            piece.bold ? styles.inlineBold : null,
            piece.code
              ? [styles.inlineCode, { backgroundColor: theme.colors.surfaceAlt, color: theme.colors.primary }]
              : null,
          ]}
        >
          {piece.text}
        </Text>
      ))}
    </>
  );
}

function AssistantMarkup({ text, color }: { text: string; color: string }) {
  const { theme } = useTheme();
  const lines = sanitizeAssistantText(text).trimEnd().split('\n');
  const blocks: React.ReactNode[] = [];
  let paragraph: string[] = [];

  const flushParagraph = () => {
    const content = paragraph.join('\n').trim();
    if (!content) {
      paragraph = [];
      return;
    }
    blocks.push(
      <ThemedText key={`p-${blocks.length}`} variant="body" color={color} style={styles.assistantParagraph}>
        <InlineMarkup text={content} color={color} />
      </ThemedText>,
    );
    paragraph = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      flushParagraph();
      continue;
    }

    const heading = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (heading) {
      flushParagraph();
      blocks.push(
        <ThemedText key={`h-${blocks.length}`} variant="subtitle" color={color} style={styles.assistantHeading}>
          <InlineMarkup text={heading[2]} color={color} />
        </ThemedText>,
      );
      continue;
    }

    const bullet = trimmed.match(/^[-*•]\s+(.+)$/);
    if (bullet) {
      flushParagraph();
      blocks.push(
        <View key={`b-${blocks.length}`} style={styles.assistantListRow}>
          <ThemedText variant="body" color={theme.colors.primary} style={styles.assistantListMarker}>
            •
          </ThemedText>
          <ThemedText variant="body" color={color} style={styles.assistantListText}>
            <InlineMarkup text={bullet[1]} color={color} />
          </ThemedText>
        </View>,
      );
      continue;
    }

    const numbered = trimmed.match(/^(\d+)[.)]\s+(.+)$/);
    if (numbered) {
      flushParagraph();
      blocks.push(
        <View key={`n-${blocks.length}`} style={styles.assistantListRow}>
          <ThemedText variant="body" color={theme.colors.primary} style={styles.assistantListMarker}>
            {numbered[1]}.
          </ThemedText>
          <ThemedText variant="body" color={color} style={styles.assistantListText}>
            <InlineMarkup text={numbered[2]} color={color} />
          </ThemedText>
        </View>,
      );
      continue;
    }

    paragraph.push(line);
  }

  flushParagraph();
  return <>{blocks}</>;
}

function AgentActivityTimeline({ steps }: { steps: AgentActivityStep[] }) {
  const { theme } = useTheme();
  if (!steps.length) return null;

  return (
    <View style={styles.activityTimeline}>
      {steps.map((step, idx) => {
        const active = idx === steps.length - 1 && !step.done;
        return (
          <View key={`${step.key}-${idx}`} style={styles.activityStep}>
            <View style={styles.activityRail}>
              <View
                style={[
                  styles.activityLine,
                  {
                    backgroundColor: theme.colors.border,
                    top: idx === 0 ? 11 : 0,
                    bottom: idx === steps.length - 1 ? 22 : 0,
                  },
                ]}
              />
              <View
                style={[
                  styles.activityDot,
                  { backgroundColor: active ? theme.colors.primary : theme.colors.textMuted },
                ]}
              />
            </View>
            <View style={styles.activityContent}>
              <ThemedText
                variant="body"
                weight={active ? '700' : '500'}
                color={active ? theme.colors.text : theme.colors.textMuted}
                style={styles.activityLabel}
              >
                {step.label}
              </ThemedText>
              {step.detail ? (
                <ThemedText variant="caption" color={theme.colors.textMuted} style={styles.activityDetail}>
                  {step.detail}
                </ThemedText>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

function Bubble({ message }: { message: ChatMessage }) {
  const { theme } = useTheme();
  const { t } = useLanguage();
  const isUser = message.role === 'user';
  const showStatus = message.pending && !message.text;
  const isImageOnly = isUser && !!message.image && !message.text && !showStatus;
  const textColor = isUser
    ? theme.colors.onPrimary
    : message.error
      ? theme.colors.danger
      : theme.colors.text;

  if (!isUser) {
    const { parts, hasMarker } = splitAssistantText(message.text);
    const hasProducts = !!message.products?.length;

    return (
      <View style={[styles.bubbleRow, styles.rowStart]}>
        <View style={styles.assistantMessage}>
          {showStatus ? (
            message.activity?.length ? (
              <AgentActivityTimeline steps={message.activity} />
            ) : (
              <ThemedText variant="body" color={theme.colors.textMuted} style={styles.assistantText}>
                {t('thinking')}
              </ThemedText>
            )
          ) : (
            <>
              {parts.map((part, idx) => (
                <React.Fragment key={idx}>
                  {!!part && (
                    <AssistantMarkup
                      text={part}
                      color={message.error ? theme.colors.danger : theme.colors.text}
                    />
                  )}
                  {hasProducts && idx < parts.length - 1 ? (
                    <ProductCarousel products={message.products} />
                  ) : null}
                </React.Fragment>
              ))}
              {hasProducts && !hasMarker && !message.pending ? (
                <ProductCarousel products={message.products} />
              ) : null}
            </>
          )}

          <ThemedText variant="caption" color={theme.colors.textFaint} style={styles.assistantTime}>
            {message.time}
          </ThemedText>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.bubbleRow, isUser ? styles.rowEnd : styles.rowStart]}>
      <View
        style={[
          styles.bubble,
          isUser
            ? [styles.userBubble, isImageOnly ? styles.imageOnlyBubble : { backgroundColor: theme.colors.primary }]
            : [styles.assistantBubble, { backgroundColor: theme.colors.surfaceAlt }],
        ]}
      >
        {message.image ? (
          <Image
            source={{ uri: message.image }}
            style={[styles.bubbleImage, isImageOnly && styles.imageOnlyBubbleImage]}
          />
        ) : null}

        {showStatus ? (
          <ThemedText variant="body" color={theme.colors.textMuted}>
            {t('thinking')}
          </ThemedText>
        ) : message.text ? (
          <ThemedText variant="body" color={textColor}>
            {message.text}
          </ThemedText>
        ) : null}

        <ThemedText
          variant="caption"
          color={isImageOnly ? theme.colors.textFaint : isUser ? 'rgba(255,255,255,0.75)' : theme.colors.textFaint}
          style={styles.time}
        >
          {message.time}
        </ThemedText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerSide: { width: 80, flexDirection: 'row', alignItems: 'center' },
  closeBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  headerActions: { justifyContent: 'flex-end' },
  headerCenter: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  onlineRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  historyPanel: {
    maxHeight: '78%',
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingBottom: Platform.OS === 'ios' ? 22 : 18,
  },
  historyHeader: {
    minHeight: 58,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  historyIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  newChatBtn: {
    height: 48,
    borderRadius: radius.md,
    marginHorizontal: 16,
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  historyList: { marginTop: 10 },
  historyListContent: {
    paddingHorizontal: 16,
    paddingBottom: 8,
    gap: 8,
  },
  emptyHistory: { paddingVertical: 24 },
  historyItem: {
    minHeight: 64,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  historyItemMain: { flex: 1, gap: 2 },
  currentBadge: {
    minHeight: 26,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  messages: { padding: 16, paddingBottom: 24, gap: 4 },
  bubbleRow: { flexDirection: 'row', marginVertical: 4 },
  rowStart: { justifyContent: 'flex-start' },
  rowEnd: { justifyContent: 'flex-end' },
  assistantMessage: {
    width: '100%',
    paddingVertical: 8,
  },
  assistantText: {
    lineHeight: 22,
    marginBottom: 4,
  },
  activityTimeline: {
    paddingTop: 2,
    paddingBottom: 2,
    marginBottom: 4,
  },
  activityStep: {
    minHeight: 42,
    flexDirection: 'row',
  },
  activityRail: {
    width: 24,
    alignItems: 'center',
    position: 'relative',
  },
  activityLine: {
    position: 'absolute',
    width: 1,
  },
  activityDot: {
    width: 11,
    height: 11,
    borderRadius: 6,
    marginTop: 6,
  },
  activityContent: {
    flex: 1,
    paddingBottom: 12,
  },
  activityLabel: {
    lineHeight: 21,
  },
  activityDetail: {
    marginTop: 2,
    lineHeight: 18,
  },
  assistantParagraph: {
    lineHeight: 22,
    marginBottom: 8,
  },
  assistantHeading: {
    marginTop: 6,
    marginBottom: 8,
    lineHeight: 23,
  },
  assistantListRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 6,
  },
  assistantListMarker: {
    width: 24,
    lineHeight: 22,
    textAlign: 'right',
  },
  assistantListText: {
    flex: 1,
    lineHeight: 22,
  },
  inlineBold: {
    fontWeight: '700',
  },
  inlineCode: {
    fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
    borderRadius: 4,
    paddingHorizontal: 4,
  },
  assistantTime: {
    marginTop: 2,
    alignSelf: 'flex-start',
  },
  bubble: { maxWidth: '82%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.lg },
  userBubble: { borderBottomRightRadius: 4 },
  assistantBubble: { borderBottomLeftRadius: 4, alignSelf: 'flex-start' },
  bubbleImage: { width: 200, height: 200, borderRadius: 12, marginBottom: 6 },
  imageOnlyBubble: { backgroundColor: 'transparent', paddingHorizontal: 0, paddingVertical: 0 },
  imageOnlyBubbleImage: { marginBottom: 4 },
  time: { marginTop: 4, alignSelf: 'flex-end' },
  suggestions: { marginTop: 16, gap: 8 },
  suggestTitle: { marginBottom: 4, marginLeft: 2 },
  suggestChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  suggestText: { flex: 1 },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  inputBar: {
    gap: 10,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 12 : 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  preview: {
    minHeight: 68,
    borderRadius: radius.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 8,
  },
  previewImage: { width: 52, height: 52, borderRadius: 8 },
  previewText: { flex: 1 },
  kindwiseToggle: {
    alignSelf: 'flex-start',
    minHeight: 28,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  previewRemove: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
  },
  attachBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputWrap: {
    flex: 1,
    borderRadius: radius.lg,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
    maxHeight: 120,
  },
  input: { fontSize: 15, minHeight: 24, maxHeight: 100 },
  sendBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
