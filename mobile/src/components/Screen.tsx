import React, { createContext, useCallback, useContext, useEffect, useRef } from 'react';
import {
  findNodeHandle,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ScrollViewProps,
  StyleProp,
  StyleSheet,
  TextInput,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView, Edge } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useTheme } from '@/context/ThemeContext';

type ScrollResponder = {
  scrollResponderScrollNativeHandleToKeyboard?: (
    nodeHandle: number,
    additionalOffset?: number,
    preventNegativeScrollOffset?: boolean,
  ) => void;
};

const KeyboardAwareScrollContext = createContext<(() => void) | undefined>(undefined);

export function useKeyboardAwareScroll() {
  return useContext(KeyboardAwareScrollContext);
}

interface ScreenProps {
  children: React.ReactNode;
  scroll?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  edges?: Edge[];
  padded?: boolean;
  keyboardAware?: boolean;
  keyboardExtraOffset?: number;
  keyboardVerticalOffset?: number;
  onScroll?: ScrollViewProps['onScroll'];
  scrollEventThrottle?: ScrollViewProps['scrollEventThrottle'];
  scrollRef?: React.RefObject<ScrollView | null>;
}

export function Screen({
  children,
  scroll = false,
  contentStyle,
  edges = ['top', 'left', 'right'],
  padded = true,
  keyboardAware = false,
  keyboardExtraOffset = 24,
  keyboardVerticalOffset = 0,
  onScroll,
  scrollEventThrottle,
  scrollRef: externalScrollRef,
}: ScreenProps) {
  const { theme, isDark } = useTheme();
  const internalScrollRef = useRef<ScrollView>(null);
  const scrollRef = externalScrollRef ?? internalScrollRef;
  const animationFrame = useRef<number | null>(null);
  const scheduledTimeouts = useRef<ReturnType<typeof setTimeout>[]>([]);
  const padding = padded ? { paddingHorizontal: 18 } : null;

  const clearScheduledProtection = useCallback(() => {
    if (animationFrame.current !== null) {
      cancelAnimationFrame(animationFrame.current);
      animationFrame.current = null;
    }
    scheduledTimeouts.current.forEach(clearTimeout);
    scheduledTimeouts.current = [];
  }, []);

  const protectFocusedField = useCallback(() => {
    if (!keyboardAware || !scroll) return;

    const focusedInput = TextInput.State.currentlyFocusedInput?.();
    const nodeHandle = focusedInput
      ? findNodeHandle(focusedInput as unknown as Parameters<typeof findNodeHandle>[0])
      : null;
    if (!nodeHandle) return;

    const scrollResponder = scrollRef.current?.getScrollResponder?.() as ScrollResponder | undefined;
    scrollResponder?.scrollResponderScrollNativeHandleToKeyboard?.(
      nodeHandle,
      keyboardExtraOffset,
      true,
    );
  }, [keyboardAware, keyboardExtraOffset, scroll, scrollRef]);

  const scheduleKeyboardProtection = useCallback(() => {
    if (!keyboardAware || !scroll) return;

    clearScheduledProtection();
    animationFrame.current = requestAnimationFrame(protectFocusedField);
    scheduledTimeouts.current = [
      setTimeout(protectFocusedField, 120),
      setTimeout(protectFocusedField, 320),
    ];
  }, [clearScheduledProtection, keyboardAware, protectFocusedField, scroll]);

  useEffect(() => clearScheduledProtection, [clearScheduledProtection]);

  useEffect(() => {
    if (!keyboardAware || !scroll) return undefined;

    const keyboardEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const keyboardListener = Keyboard.addListener(keyboardEvent, scheduleKeyboardProtection);

    return () => {
      keyboardListener.remove();
    };
  }, [keyboardAware, scheduleKeyboardProtection, scroll]);

  const content = scroll ? (
    <ScrollView
      ref={scrollRef}
      style={styles.flex}
      contentContainerStyle={[
        styles.scrollContent,
        keyboardAware && styles.keyboardAwareScrollContent,
        padding,
        contentStyle,
      ]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={keyboardAware ? (Platform.OS === 'ios' ? 'interactive' : 'on-drag') : 'none'}
      automaticallyAdjustKeyboardInsets={keyboardAware}
      onContentSizeChange={keyboardAware ? scheduleKeyboardProtection : undefined}
      onScroll={onScroll}
      scrollEventThrottle={scrollEventThrottle}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.flex, padding, contentStyle]}>{children}</View>
  );

  const body = keyboardAware ? (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={keyboardVerticalOffset}
    >
      {content}
    </KeyboardAvoidingView>
  ) : (
    content
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.colors.background }]} edges={edges}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <KeyboardAwareScrollContext.Provider value={keyboardAware && scroll ? scheduleKeyboardProtection : undefined}>
        {body}
      </KeyboardAwareScrollContext.Provider>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scrollContent: { paddingBottom: 32 },
  keyboardAwareScrollContent: { flexGrow: 1, paddingBottom: 96 },
});
